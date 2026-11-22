import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from app.main import app
from app.providers.storage.persistence.base import Base
from app.providers.storage.persistence import database
from app.interfaces.http.routers.settings import ensure_default_settings


@pytest.fixture(autouse=True)
async def setup_test_db():
    test_engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    test_session_factory = async_sessionmaker(test_engine, expire_on_commit=False, class_=AsyncSession)
    original_factory = database._session_factory
    original_engine = database._engine
    database._session_factory = test_session_factory
    database._engine = test_engine

    async with test_session_factory() as db:
        await ensure_default_settings(db)

    yield

    database._session_factory = original_factory
    database._engine = original_engine
    await test_engine.dispose()


@pytest.mark.asyncio
async def test_health_check():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/health")
        assert res.status_code == 200
        assert res.json()["status"] == "healthy"


@pytest.mark.asyncio
async def test_intelligence_summary():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/intelligence/summary")
        assert res.status_code == 200
        data = res.json()
        assert data["status"] in ("operational", "degraded", "warning")
        assert "recommendations" in data


@pytest.mark.asyncio
async def test_rules_crud():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        rule_data = {
            "id": "drop-zombie-sub",
            "action": "zombie",
            "direction": "server_to_client",
            "duration_ms": 0,
            "enabled": True,
        }
        create_res = await client.post("/api/v1/rules", json=rule_data)
        assert create_res.status_code == 201
        assert create_res.json()["id"] == "drop-zombie-sub"

        list_res = await client.get("/api/v1/rules")
        assert list_res.status_code == 200
        assert any(r["id"] == "drop-zombie-sub" for r in list_res.json())

        del_res = await client.delete("/api/v1/rules/drop-zombie-sub")
        assert del_res.status_code == 204


@pytest.mark.asyncio
async def test_system_status():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/system/status")
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "operational"
        assert "db_size_pretty" in data
        assert "total_sessions" in data
        assert "total_frames" in data
        assert "active_connections" in data
        assert "target_ws_url" in data


@pytest.mark.asyncio
async def test_settings_lifecycle():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Fetch settings
        res = await client.get("/api/v1/settings")
        assert res.status_code == 200
        data = res.json()
        assert "settings" in data
        assert "flat" in data
        assert "target_ws_url" in data["flat"]

        # 2. Update a setting
        update_res = await client.patch(
            "/api/v1/settings",
            json={"target_ws_url": "ws://localhost:9999", "redact_sensitive_data": False},
        )
        assert update_res.status_code == 200
        updated_flat = update_res.json()["flat"]
        assert updated_flat["target_ws_url"] == "ws://localhost:9999"
        assert updated_flat["redact_sensitive_data"] is False

        # 3. Reset settings
        reset_res = await client.post("/api/v1/settings/reset")
        assert reset_res.status_code == 200
        reset_flat = reset_res.json()["flat"]
        assert reset_flat["target_ws_url"] == "ws://localhost:3000"


@pytest.mark.asyncio
async def test_diagnostics_scan_and_clear():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Run diagnostic scan
        scan_res = await client.post("/api/v1/intelligence/scan")
        assert scan_res.status_code == 200
        data = scan_res.json()
        assert "active_anomalies" in data
        assert "recommendations" in data

        # 2. Clear anomalies
        clear_res = await client.post("/api/v1/intelligence/anomalies/clear")
        assert clear_res.status_code == 200
        assert clear_res.json()["status"] == "success"
