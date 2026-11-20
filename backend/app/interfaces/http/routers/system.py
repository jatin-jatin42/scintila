"""HTTP Router: Live System Status, PostgreSQL Storage Metrics & Engine Telemetry."""
from datetime import datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import text, select, func
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.config import settings
from app.core.logging import logger
from app.providers.storage.memory.ring import global_ring_buffer
from app.providers.storage.persistence.database import get_db_session
from app.providers.storage.persistence.models.sessions.session_model import SessionModel
from app.providers.storage.persistence.models.frames.frame_record_model import FrameRecordModel
from app.providers.storage.persistence.models.rules.chaos_rule_model import ChaosRuleModel
from app.providers.storage.persistence.models.anomalies.anomaly_model import AnomalyModel
from app.providers.storage.persistence.spooler import global_frame_spooler

router = APIRouter(prefix="/system", tags=["System & Storage"])

_startup_time = datetime.now(timezone.utc)


def format_bytes(size: int) -> str:
    if size < 1024:
        return f"{size} B"
    elif size < 1024 * 1024:
        return f"{size / 1024:.1f} KB"
    elif size < 1024 * 1024 * 1024:
        return f"{size / (1024 * 1024):.1f} MB"
    return f"{size / (1024 * 1024 * 1024):.2f} GB"


class SystemStatusResponse(BaseModel):
    status: str
    uptime_seconds: int
    proxy_port: int
    target_ws_url: str
    active_connections: int
    db_size_bytes: int
    db_size_pretty: str
    total_sessions: int
    total_frames: int
    total_rules: int
    total_anomalies: int
    spooler_queue_size: int
    spooler_batch_size: int
    spooler_flush_interval_ms: int
    redact_sensitive_data: bool
    record_all_sessions: bool
    timestamp: datetime


@router.get("/status", response_model=SystemStatusResponse)
async def get_system_status(
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> SystemStatusResponse:
    """
    Returns real-time proxy daemon and PostgreSQL storage telemetry,
    including disk utilization, record totals, active sockets, and spooler depth.
    """
    now = datetime.now(timezone.utc)
    uptime = int((now - _startup_time).total_seconds())

    # 1. Gather active socket sessions
    active_conns = 0
    if hasattr(request.app.state, "proxy_server") and request.app.state.proxy_server:
        active_conns = len(request.app.state.proxy_server._active_sessions)

    # 2. Query PostgreSQL disk size and table counts
    db_size_bytes = 0
    total_sessions = 0
    total_frames = 0
    total_rules = 0
    total_anomalies = 0

    try:
        # Check if running PostgreSQL
        if settings.DATABASE_URL.startswith("postgresql"):
            size_result = await db.execute(text("SELECT pg_database_size(current_database());"))
            db_size_bytes = size_result.scalar() or 0
        else:
            db_size_bytes = 1024 * 1024  # Default fallback for SQLite in-memory tests

        sess_cnt = await db.execute(select(func.count(SessionModel.id)))
        total_sessions = sess_cnt.scalar() or 0

        frames_cnt = await db.execute(select(func.count(FrameRecordModel.id)))
        total_frames = frames_cnt.scalar() or 0

        rules_cnt = await db.execute(select(func.count(ChaosRuleModel.id)))
        total_rules = rules_cnt.scalar() or 0

        anom_cnt = await db.execute(select(func.count(AnomalyModel.id)))
        total_anomalies = anom_cnt.scalar() or 0
    except Exception as e:
        logger.warning(f"[SystemStatus] Error querying PostgreSQL statistics: {e}")

    return SystemStatusResponse(
        status="operational",
        uptime_seconds=uptime,
        proxy_port=settings.PROXY_PORT,
        target_ws_url=settings.TARGET_WS_URL,
        active_connections=active_conns,
        db_size_bytes=db_size_bytes,
        db_size_pretty=format_bytes(db_size_bytes),
        total_sessions=total_sessions,
        total_frames=total_frames,
        total_rules=total_rules,
        total_anomalies=total_anomalies,
        spooler_queue_size=global_frame_spooler._queue.qsize(),
        spooler_batch_size=settings.SPOOLER_BATCH_SIZE,
        spooler_flush_interval_ms=settings.SPOOLER_FLUSH_INTERVAL_MS,
        redact_sensitive_data=settings.REDACT_SENSITIVE_DATA,
        record_all_sessions=settings.RECORD_ALL_SESSIONS,
        timestamp=now,
    )
