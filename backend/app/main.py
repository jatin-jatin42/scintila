import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import AsyncGenerator
from fastapi import FastAPI, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.logging import setup_logging, logger
from app.engine.server import ProxyServer
from app.providers.storage.persistence.base import Base
from app.providers.storage.persistence.database import get_engine
import app.providers.storage.persistence.models  # noqa: F401
from app.interfaces.http.routers import (
    health,
    rules,
    intelligence,
    stream,
    sessions,
    system,
    settings as settings_router,
    presets,
    workspaces,
    history,
)


async def _workspace_cleanup_loop() -> None:
    """Background task running every 3 hours to purge workspaces inactive for > 18 hours."""
    from sqlalchemy import delete
    from app.providers.storage.persistence.database import get_session_factory
    from app.providers.storage.persistence.models.workspaces.workspace_model import WorkspaceModel

    interval_seconds = 3 * 3600  # 3 hours
    ttl_hours = 18

    while True:
        try:
            cutoff = datetime.now(timezone.utc) - timedelta(hours=ttl_hours)
            factory = get_session_factory()
            async with factory() as db:
                res = await db.execute(
                    delete(WorkspaceModel).where(WorkspaceModel.last_active_at < cutoff)
                )
                await db.commit()
                if res.rowcount:
                    logger.info(
                        f"[WorkspaceCleanup] Purged {res.rowcount} inactive workspace(s) (>18h idle)."
                    )
        except asyncio.CancelledError:
            break
        except Exception as e:
            logger.warning(f"[WorkspaceCleanup] Error during periodic cleanup: {e}")

        try:
            await asyncio.sleep(interval_seconds)
        except asyncio.CancelledError:
            break


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    setup_logging(debug=settings.DEBUG)
    logger.info(f"[{settings.PROJECT_NAME}] Starting Control Plane API v{settings.VERSION}...")

    # Auto-initialize database tables if PostgreSQL / SQLite is reachable
    try:
        engine = get_engine()
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            if not settings.DATABASE_URL.startswith("sqlite"):
                from sqlalchemy import text
                for tbl in ("sessions", "chaos_rules", "anomalies", "client_presets"):
                    await conn.execute(
                        text(
                            f"ALTER TABLE {tbl} ADD COLUMN IF NOT EXISTS "
                            "workspace_id VARCHAR(36) REFERENCES workspaces(id) ON DELETE CASCADE"
                        )
                    )
        logger.info("[Database] Schema tables initialized.")

        # Seed system settings and sync persisted chaos rules
        from app.providers.storage.persistence.database import get_session_factory
        from app.interfaces.http.routers.settings import ensure_default_settings
        from app.providers.storage.persistence.models.rules.chaos_rule_model import ChaosRuleModel
        from app.domain.rules import ChaosRule, ChaosActionType, RuleTargetDirection
        from app.modules.chaos.registry import global_rule_registry
        from sqlalchemy import select

        factory = get_session_factory()
        async with factory() as db:
            await ensure_default_settings(db)
            rule_rows = await db.execute(select(ChaosRuleModel).where(ChaosRuleModel.enabled.is_(True)))
            for r in rule_rows.scalars().all():
                domain_rule = ChaosRule(
                    id=r.id,
                    action=ChaosActionType(r.action.value),
                    direction=RuleTargetDirection(r.direction.value),
                    duration_ms=r.duration_ms,
                    target_opcode=r.target_opcode,
                    enabled=r.enabled,
                )
                global_rule_registry.register(domain_rule)
        logger.info("[Database] System settings and active chaos rules hydrated from PostgreSQL.")
    except Exception as e:
        logger.warning(f"[Database] Could not auto-initialize tables or seed at startup: {e}")

    # Start the low-level RFC 6455 Proxy Server on PROXY_PORT (8080)
    proxy_server = ProxyServer(
        host=settings.HOST,
        port=settings.PROXY_PORT,
        target_ws_url=settings.TARGET_WS_URL,
        record_sessions=settings.RECORD_ALL_SESSIONS,
    )
    try:
        await proxy_server.start()
        app.state.proxy_server = proxy_server
    except Exception as e:
        logger.warning(f"Could not bind ProxyServer on port {settings.PROXY_PORT} at startup: {e}")

    app.state.shutting_down = False
    cleanup_task = asyncio.create_task(_workspace_cleanup_loop(), name="workspace_cleanup_loop")

    yield

    app.state.shutting_down = True
    cleanup_task.cancel()
    try:
        await cleanup_task
    except asyncio.CancelledError:
        pass

    if hasattr(app.state, "proxy_server"):
        await app.state.proxy_server.stop()
    logger.info(f"[{settings.PROJECT_NAME}] Shutting down cleanly...")


def create_application() -> FastAPI:
    app = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.VERSION,
        description="L7 WebSocket & Subscription Chaos Proxy Control Plane",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    api_v1 = APIRouter(prefix=settings.API_V1_PREFIX)
    api_v1.include_router(health.router)
    api_v1.include_router(rules.router)
    api_v1.include_router(sessions.router)
    api_v1.include_router(stream.router)
    api_v1.include_router(intelligence.router)
    api_v1.include_router(system.router)
    api_v1.include_router(settings_router.router)
    api_v1.include_router(presets.router)
    api_v1.include_router(workspaces.router)
    api_v1.include_router(history.router)

    app.include_router(api_v1)

    @app.get("/")
    async def root():
        return {
            "name": settings.PROJECT_NAME,
            "version": settings.VERSION,
            "docs": "/docs",
            "health": f"{settings.API_V1_PREFIX}/health",
            "stream": f"{settings.API_V1_PREFIX}/stream/events",
            "sessions": f"{settings.API_V1_PREFIX}/sessions",
            "proxy_ingress": f"ws://{settings.HOST}:{settings.PROXY_PORT}",
        }

    return app


app = create_application()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=settings.DEBUG)
