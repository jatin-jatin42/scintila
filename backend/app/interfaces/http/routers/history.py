"""HTTP Router: User Input History (Top Latest 7 per Input Type)."""
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.providers.storage.persistence.database import get_db_session
from app.providers.storage.persistence.models.history.input_history_model import UserInputHistoryModel

router = APIRouter(prefix="/history", tags=["Input History"])


class InputHistoryDTO(BaseModel):
    id: str
    input_type: str
    value: str
    updated_at: datetime


class RecordInputHistoryDTO(BaseModel):
    input_type: str = Field(..., min_length=1, max_length=32)
    value: str = Field(..., min_length=1)


@router.get("", response_model=list[InputHistoryDTO])
async def get_recent_inputs(
    input_type: str = Query(..., description="Input category (e.g. socket_url, target_ws_url, payload)"),
    limit: int = Query(default=7, ge=1, le=20),
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> list[InputHistoryDTO]:
    """Returns the top latest N (default 7) distinct user inputs for the active workspace."""
    stmt = (
        select(UserInputHistoryModel)
        .where(
            UserInputHistoryModel.workspace_id == ctx.workspace_id,
            UserInputHistoryModel.input_type == input_type,
        )
        .order_by(UserInputHistoryModel.updated_at.desc())
        .limit(limit)
    )
    res = await db.execute(stmt)
    rows = res.scalars().all()
    return [
        InputHistoryDTO(
            id=r.id,
            input_type=r.input_type,
            value=r.value,
            updated_at=r.updated_at,
        )
        for r in rows
    ]


@router.post("", response_model=InputHistoryDTO, status_code=201)
async def record_input(
    dto: RecordInputHistoryDTO,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> InputHistoryDTO:
    """Stores or refreshes a user input in the database so it appears in the latest-7 dropdown."""
    clean_val = dto.value.strip()
    stmt = select(UserInputHistoryModel).where(
        UserInputHistoryModel.workspace_id == ctx.workspace_id,
        UserInputHistoryModel.input_type == dto.input_type,
        UserInputHistoryModel.value == clean_val,
    )
    res = await db.execute(stmt)
    existing = res.scalar_one_or_none()
    now = datetime.now(timezone.utc)

    if existing:
        existing.updated_at = now
        await db.commit()
        await db.refresh(existing)
        return InputHistoryDTO(
            id=existing.id,
            input_type=existing.input_type,
            value=existing.value,
            updated_at=existing.updated_at,
        )

    entry = UserInputHistoryModel(
        id=str(uuid.uuid4()),
        workspace_id=ctx.workspace_id,
        input_type=dto.input_type,
        value=clean_val,
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return InputHistoryDTO(
        id=entry.id,
        input_type=entry.input_type,
        value=entry.value,
        updated_at=entry.updated_at,
    )
