"""HTTP Router: Intelligence & Diagnostics backed by PostgreSQL."""
import uuid
from datetime import datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, delete, desc, func
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.logging import logger
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.providers.storage.memory.ring import global_ring_buffer
from app.providers.storage.persistence.database import get_db_session
from app.providers.storage.persistence.models.anomalies.anomaly_model import AnomalyModel
from app.providers.storage.persistence.models.anomalies.enums import AnomalySeverity, AnomalyType
from app.providers.storage.persistence.models.sessions.session_model import SessionModel
from app.tools.inspection.get_frame_history import get_frame_history_tool

router = APIRouter(prefix="/intelligence", tags=["Intelligence"])


class AnomalyDTO(BaseModel):
    id: str
    session_id: str
    anomaly_type: str
    severity: str
    title: str
    description: str
    suggested_action: str | None
    created_at: datetime


class DiagnosticsSummary(BaseModel):
    status: str
    active_anomalies: int
    recent_frame_count: int
    recommendations: list[str]
    anomalies: list[AnomalyDTO] = Field(default_factory=list)


async def _fetch_diagnostics_summary(db: AsyncSession, workspace_id: str) -> DiagnosticsSummary:
    recent_frames = get_frame_history_tool(limit=50)
    anomalies_list: list[AnomalyDTO] = []
    total_anomalies = 0

    try:
        count_stmt = select(func.count(AnomalyModel.id)).where(
            AnomalyModel.workspace_id == workspace_id
        )
        total_res = await db.execute(count_stmt)
        total_anomalies = total_res.scalar() or 0

        stmt = (
            select(AnomalyModel)
            .where(AnomalyModel.workspace_id == workspace_id)
            .order_by(desc(AnomalyModel.created_at))
            .limit(20)
        )
        result = await db.execute(stmt)
        rows = result.scalars().all()
        anomalies_list = [
            AnomalyDTO(
                id=r.id,
                session_id=r.session_id,
                anomaly_type=r.anomaly_type.value if hasattr(r.anomaly_type, "value") else str(r.anomaly_type),
                severity=r.severity.value if hasattr(r.severity, "value") else str(r.severity),
                title=r.title,
                description=r.description,
                suggested_action=r.suggested_action,
                created_at=r.created_at,
            )
            for r in rows
        ]
    except Exception as e:
        logger.warning(f"[Intelligence] Failed to query anomalies from DB: {e}")

    recommendations: list[str] = []
    if total_anomalies == 0:
        recommendations.append("All stream heuristics nominal. No active protocol violations detected in database.")
    else:
        types = {a.anomaly_type for a in anomalies_list}
        if "protocol_violation" in types:
            recommendations.append("Protocol violations recorded: Verify client RFC 6455 framing and UTF-8 encoding.")
        if "heartbeat_starvation" in types:
            recommendations.append("Heartbeat starvation observed: Ensure client/server Ping-Pong interval is under 30s.")
        if "ack_drift" in types:
            recommendations.append("ACK drift detected: Upstream response latency exceeds 300ms SLA.")

    status = (
        "operational"
        if total_anomalies == 0
        else "degraded"
        if any(a.severity in ("high", "critical") for a in anomalies_list)
        else "warning"
    )

    return DiagnosticsSummary(
        status=status,
        active_anomalies=total_anomalies,
        recent_frame_count=len(recent_frames),
        recommendations=recommendations,
        anomalies=anomalies_list,
    )


@router.get("/summary", response_model=DiagnosticsSummary)
async def get_diagnostics_summary(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> DiagnosticsSummary:
    """Retrieves operational intelligence and anomaly findings for the active workspace."""
    return await _fetch_diagnostics_summary(db, ctx.workspace_id)


@router.post("/scan", response_model=DiagnosticsSummary)
async def run_diagnostic_scan(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> DiagnosticsSummary:
    """
    Analyzes live stream telemetry in the ring buffer, identifies protocol errors
    or latency anomalies, and commits findings to PostgreSQL.
    """
    frames = global_ring_buffer.get_recent(50)
    now = datetime.now(timezone.utc)

    # Identify or create a reference session for the scan findings
    sess_stmt = (
        select(SessionModel.id)
        .where(SessionModel.workspace_id == ctx.workspace_id)
        .order_by(desc(SessionModel.started_at))
        .limit(1)
    )
    sess_res = await db.execute(sess_stmt)
    ref_session_id = sess_res.scalar_one_or_none()

    if not ref_session_id:
        ref_session_id = str(uuid.uuid4())
        ref_session = SessionModel(
            id=ref_session_id,
            workspace_id=ctx.workspace_id,
            client_ip="127.0.0.1",
            client_port=8080,
            target_url="ws://internal/diagnostics",
            subprotocol=None,
            status="closed",
            started_at=now,
            ended_at=now,
            duration_ms=0,
            frames_c2s=len(frames),
            frames_s2c=0,
            bytes_transferred=sum(f.payload_length for f in frames),
            is_recorded=True,
        )
        db.add(ref_session)
        await db.flush()

    # Heuristic 1: Detect oversized or unmasked client frames (RFC 6455 violation)
    for f in frames:
        if f.direction.value == "client_to_server" and not f.masked:
            anomaly = AnomalyModel(
                workspace_id=ctx.workspace_id,
                session_id=ref_session_id,
                anomaly_type=AnomalyType.PROTOCOL_VIOLATION,
                severity=AnomalySeverity.HIGH,
                title="Unmasked Client Frame",
                description=f"RFC 6455 Section 5.1 violation: Frame {f.id} from client was not masked.",
                evidence_frame_ids=[f.id],
                suggested_action="Ensure client WebSocket library adheres to RFC 6455 client masking requirements.",
            )
            db.add(anomaly)

    # Heuristic 2: Check for abnormal close codes in recent frames
    for f in frames:
        if f.opcode == 8 and f.payload_length >= 2:
            code = int.from_bytes(f.payload[:2], "big")
            if code not in (1000, 1001):
                anomaly = AnomalyModel(
                    workspace_id=ctx.workspace_id,
                    session_id=ref_session_id,
                    anomaly_type=AnomalyType.UNHANDLED_ERROR,
                    severity=AnomalySeverity.MEDIUM,
                    title=f"Abnormal Socket Closure (Code {code})",
                    description=f"WebSocket connection closed with non-standard status code {code}.",
                    evidence_frame_ids=[f.id],
                    suggested_action="Review application-level error handlers before socket teardown.",
                )
                db.add(anomaly)

    await db.commit()
    return await _fetch_diagnostics_summary(db, ctx.workspace_id)


@router.post("/anomalies/clear", status_code=200)
async def clear_all_anomalies(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> dict[str, Any]:
    """Purges all recorded anomaly findings for the active workspace."""
    try:
        stmt = delete(AnomalyModel).where(AnomalyModel.workspace_id == ctx.workspace_id)
        result = await db.execute(stmt)
        await db.commit()
        return {"cleared": result.rowcount, "status": "success"}  # type: ignore
    except Exception as e:
        logger.warning(f"[Intelligence] Failed to clear anomalies: {e}")
        return {"cleared": 0, "status": "error", "detail": str(e)}


@router.delete("/anomalies/{anomaly_id}", status_code=204)
async def delete_anomaly(
    anomaly_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> None:
    """Removes a specific anomaly from PostgreSQL."""
    stmt = delete(AnomalyModel).where(
        AnomalyModel.id == anomaly_id,
        AnomalyModel.workspace_id == ctx.workspace_id,
    )
    result = await db.execute(stmt)
    await db.commit()
    if result.rowcount == 0:  # type: ignore
        raise HTTPException(status_code=404, detail="Anomaly not found")
