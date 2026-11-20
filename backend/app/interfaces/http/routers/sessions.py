"""HTTP Router: Sessions, Historical Frames & JSON/CSV Export."""
import csv
import io
import json
from datetime import datetime
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.providers.storage.persistence.database import get_db_session
from app.providers.storage.persistence.models import SessionModel, FrameRecordModel

router = APIRouter(prefix="/sessions", tags=["Sessions"])


class SessionSummaryDTO(BaseModel):
    id: str
    client_ip: str
    client_port: int
    target_url: str
    subprotocol: str | None
    status: str
    started_at: datetime
    ended_at: datetime | None
    duration_ms: int | None
    frames_c2s: int
    frames_s2c: int
    bytes_transferred: int
    close_code: int | None
    is_recorded: bool


class FrameRecordDTO(BaseModel):
    id: str
    sequence_num: int
    direction: str
    opcode: int
    fin: bool
    payload_length: int
    payload_text: str | None
    payload_json: dict | None = None
    delta_ms: int
    frame_timestamp: datetime


@router.get("", response_model=list[SessionSummaryDTO])
async def list_sessions(
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> list[SessionSummaryDTO]:
    """Retrieves paginated historical and active sessions scoped to the active workspace."""
    stmt = (
        select(SessionModel)
        .where(SessionModel.workspace_id == ctx.workspace_id)
        .order_by(desc(SessionModel.started_at))
        .limit(limit)
        .offset(offset)
    )
    result = await db.execute(stmt)
    sessions = result.scalars().all()
    return [
        SessionSummaryDTO(
            id=s.id,
            client_ip=s.client_ip,
            client_port=s.client_port,
            target_url=s.target_url,
            subprotocol=s.subprotocol,
            status=str(s.status),
            started_at=s.started_at,
            ended_at=s.ended_at,
            duration_ms=s.duration_ms,
            frames_c2s=s.frames_c2s,
            frames_s2c=s.frames_s2c,
            bytes_transferred=s.bytes_transferred,
            close_code=s.close_code,
            is_recorded=s.is_recorded,
        )
        for s in sessions
    ]


@router.get("/{session_id}", response_model=SessionSummaryDTO)
async def get_session(
    session_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> SessionSummaryDTO:
    """Retrieves metadata for a specific session in the active workspace."""
    stmt = select(SessionModel).where(
        SessionModel.id == session_id,
        SessionModel.workspace_id == ctx.workspace_id,
    )
    result = await db.execute(stmt)
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    return SessionSummaryDTO(
        id=session.id,
        client_ip=session.client_ip,
        client_port=session.client_port,
        target_url=session.target_url,
        subprotocol=session.subprotocol,
        status=str(session.status),
        started_at=session.started_at,
        ended_at=session.ended_at,
        duration_ms=session.duration_ms,
        frames_c2s=session.frames_c2s,
        frames_s2c=session.frames_s2c,
        bytes_transferred=session.bytes_transferred,
        close_code=session.close_code,
        is_recorded=session.is_recorded,
    )


@router.get("/{session_id}/frames", response_model=list[FrameRecordDTO])
async def get_session_frames(
    session_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> list[FrameRecordDTO]:
    """Retrieves recorded frames for a given session in the active workspace."""
    sess_stmt = select(SessionModel.id).where(
        SessionModel.id == session_id,
        SessionModel.workspace_id == ctx.workspace_id,
    )
    sess_res = await db.execute(sess_stmt)
    if not sess_res.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Session not found")

    stmt = (
        select(FrameRecordModel)
        .where(FrameRecordModel.session_id == session_id)
        .order_by(FrameRecordModel.sequence_num)
    )
    result = await db.execute(stmt)
    frames = result.scalars().all()
    return [
        FrameRecordDTO(
            id=f.id,
            sequence_num=f.sequence_num,
            direction=str(f.direction),
            opcode=f.opcode,
            fin=f.fin,
            payload_length=f.payload_length,
            payload_text=f.payload_text,
            payload_json=f.payload_json,
            delta_ms=f.delta_ms,
            frame_timestamp=f.frame_timestamp,
        )
        for f in frames
    ]


@router.get("/{session_id}/export")
async def export_session(
    session_id: str,
    format: Literal["json", "csv"] = Query(default="json"),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> Response:
    """Exports a recorded session and all its frames as downloadable JSON or CSV."""
    sess_res = await db.execute(
        select(SessionModel).where(
            SessionModel.id == session_id,
            SessionModel.workspace_id == ctx.workspace_id,
        )
    )
    session = sess_res.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    frames_res = await db.execute(
        select(FrameRecordModel)
        .where(FrameRecordModel.session_id == session_id)
        .order_by(FrameRecordModel.sequence_num)
    )
    frames = frames_res.scalars().all()

    if format == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow([
            "sequence_num",
            "timestamp",
            "direction",
            "opcode",
            "fin",
            "masked",
            "payload_length",
            "delta_ms",
            "payload_text",
        ])
        for f in frames:
            writer.writerow([
                f.sequence_num,
                f.frame_timestamp.isoformat(),
                str(f.direction.value if hasattr(f.direction, "value") else f.direction),
                f.opcode,
                f.fin,
                f.masked,
                f.payload_length,
                f.delta_ms,
                f.payload_text or "",
            ])
        return Response(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="scintila-session-{session_id[:8]}.csv"'
            },
        )

    payload = {
        "session": {
            "id": session.id,
            "workspace_id": session.workspace_id,
            "target_url": session.target_url,
            "subprotocol": session.subprotocol,
            "status": str(session.status.value if hasattr(session.status, "value") else session.status),
            "started_at": session.started_at.isoformat(),
            "ended_at": session.ended_at.isoformat() if session.ended_at else None,
            "duration_ms": session.duration_ms,
            "frames_c2s": session.frames_c2s,
            "frames_s2c": session.frames_s2c,
            "bytes_transferred": session.bytes_transferred,
        },
        "frames": [
            {
                "id": f.id,
                "sequence_num": f.sequence_num,
                "timestamp": f.frame_timestamp.isoformat(),
                "direction": str(f.direction.value if hasattr(f.direction, "value") else f.direction),
                "opcode": f.opcode,
                "fin": f.fin,
                "masked": f.masked,
                "payload_length": f.payload_length,
                "delta_ms": f.delta_ms,
                "payload_text": f.payload_text,
                "payload_json": f.payload_json,
            }
            for f in frames
        ],
    }
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="scintila-session-{session_id[:8]}.json"'
        },
    )
