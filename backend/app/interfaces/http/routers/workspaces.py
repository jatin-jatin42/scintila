"""HTTP Router: Multi-Session Workspace Management (Create, Switch, Rename, Delete)."""
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.workspace import (
    WorkspaceContext,
    get_workspace_context,
    set_workspace_cookies,
)
from app.providers.storage.persistence.database import get_db_session
from app.providers.storage.persistence.models.workspaces.workspace_model import WorkspaceModel

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


class WorkspaceDTO(BaseModel):
    id: str
    name: str
    last_active_at: datetime
    created_at: datetime
    is_active: bool = False


class WorkspaceListResponse(BaseModel):
    active_workspace_id: str
    workspaces: list[WorkspaceDTO]


class CreateWorkspaceDTO(BaseModel):
    name: str | None = Field(default=None, max_length=128)


class RenameWorkspaceDTO(BaseModel):
    name: str = Field(..., min_length=1, max_length=128)


@router.get("", response_model=WorkspaceListResponse)
async def list_workspaces(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> WorkspaceListResponse:
    """Lists all isolated workspaces (Session 1, 2, 3...) owned by this browser."""
    stmt = (
        select(WorkspaceModel)
        .where(WorkspaceModel.owner_token == ctx.owner_token)
        .order_by(WorkspaceModel.created_at.asc())
    )
    res = await db.execute(stmt)
    rows = res.scalars().all()

    return WorkspaceListResponse(
        active_workspace_id=ctx.workspace_id,
        workspaces=[
            WorkspaceDTO(
                id=w.id,
                name=w.name,
                last_active_at=w.last_active_at,
                created_at=w.created_at,
                is_active=(w.id == ctx.workspace_id),
            )
            for w in rows
        ],
    )


@router.post("", response_model=WorkspaceDTO, status_code=201)
async def create_workspace(
    dto: CreateWorkspaceDTO,
    response: Response,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> WorkspaceDTO:
    """Creates a new isolated workspace (e.g. Session 2, Session 3) and activates it."""
    stmt = select(WorkspaceModel).where(WorkspaceModel.owner_token == ctx.owner_token)
    res = await db.execute(stmt)
    existing = res.scalars().all()

    name = dto.name.strip() if dto.name and dto.name.strip() else f"Session {len(existing) + 1}"
    now = datetime.now(timezone.utc)
    new_ws = WorkspaceModel(
        id=str(uuid.uuid4()),
        owner_token=ctx.owner_token,
        name=name,
        last_active_at=now,
    )
    db.add(new_ws)
    await db.commit()
    await db.refresh(new_ws)

    set_workspace_cookies(response, ctx.owner_token, new_ws.id)
    return WorkspaceDTO(
        id=new_ws.id,
        name=new_ws.name,
        last_active_at=new_ws.last_active_at,
        created_at=new_ws.created_at,
        is_active=True,
    )


@router.post("/{workspace_id}/activate", response_model=WorkspaceDTO)
async def activate_workspace(
    workspace_id: str,
    response: Response,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> WorkspaceDTO:
    """Switches the active workspace for this browser."""
    stmt = select(WorkspaceModel).where(
        WorkspaceModel.id == workspace_id,
        WorkspaceModel.owner_token == ctx.owner_token,
    )
    res = await db.execute(stmt)
    ws = res.scalar_one_or_none()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")

    ws.last_active_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(ws)

    set_workspace_cookies(response, ctx.owner_token, ws.id)
    return WorkspaceDTO(
        id=ws.id,
        name=ws.name,
        last_active_at=ws.last_active_at,
        created_at=ws.created_at,
        is_active=True,
    )


@router.patch("/{workspace_id}", response_model=WorkspaceDTO)
async def rename_workspace(
    workspace_id: str,
    dto: RenameWorkspaceDTO,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> WorkspaceDTO:
    """Renames an existing workspace."""
    stmt = select(WorkspaceModel).where(
        WorkspaceModel.id == workspace_id,
        WorkspaceModel.owner_token == ctx.owner_token,
    )
    res = await db.execute(stmt)
    ws = res.scalar_one_or_none()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")

    ws.name = dto.name.strip()
    ws.last_active_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(ws)

    return WorkspaceDTO(
        id=ws.id,
        name=ws.name,
        last_active_at=ws.last_active_at,
        created_at=ws.created_at,
        is_active=(ws.id == ctx.workspace_id),
    )


@router.delete("/{workspace_id}", status_code=200)
async def delete_workspace(
    workspace_id: str,
    response: Response,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> dict[str, str]:
    """Deletes a workspace and cascades deletion to all its sessions, frames, rules, presets, and history."""
    stmt = delete(WorkspaceModel).where(
        WorkspaceModel.id == workspace_id,
        WorkspaceModel.owner_token == ctx.owner_token,
    )
    res = await db.execute(stmt)
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Workspace not found")
    await db.commit()

    # If the active workspace was deleted, switch to another remaining one or create Session 1
    next_stmt = (
        select(WorkspaceModel)
        .where(WorkspaceModel.owner_token == ctx.owner_token)
        .order_by(WorkspaceModel.last_active_at.desc())
        .limit(1)
    )
    next_res = await db.execute(next_stmt)
    next_ws = next_res.scalar_one_or_none()
    if not next_ws:
        next_ws = WorkspaceModel(
            id=str(uuid.uuid4()),
            owner_token=ctx.owner_token,
            name="Session 1",
            last_active_at=datetime.now(timezone.utc),
        )
        db.add(next_ws)
        await db.commit()

    set_workspace_cookies(response, ctx.owner_token, next_ws.id)
    return {"deleted_workspace_id": workspace_id, "active_workspace_id": next_ws.id}
