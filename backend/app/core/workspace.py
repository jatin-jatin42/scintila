"""Zero-Auth Workspace & Owner Token Resolution with 18-hour Sliding TTL Renewal."""
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from fastapi import Depends, Request, Response
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from app.providers.storage.persistence.database import get_db_session
from app.providers.storage.persistence.models.workspaces.workspace_model import WorkspaceModel

OWNER_COOKIE = "scintila_owner_token"
WORKSPACE_COOKIE = "scintila_workspace_id"
COOKIE_MAX_AGE = 30 * 24 * 3600  # 30 days browser identity cookie


@dataclass
class WorkspaceContext:
    owner_token: str
    workspace_id: str
    workspace_name: str


def set_workspace_cookies(response: Response, owner_token: str, workspace_id: str) -> None:
    response.set_cookie(
        key=OWNER_COOKIE,
        value=owner_token,
        httponly=True,
        samesite="lax",
        max_age=COOKIE_MAX_AGE,
        path="/",
    )
    response.set_cookie(
        key=WORKSPACE_COOKIE,
        value=workspace_id,
        httponly=False,  # Readable by frontend JS if needed for WebSocket path construction
        samesite="lax",
        max_age=COOKIE_MAX_AGE,
        path="/",
    )


async def get_workspace_context(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> WorkspaceContext:
    """
    Resolves the caller's anonymous owner_token and active workspace_id.
    Auto-creates Workspace 1 on first visit with zero login/auth overhead,
    and slides `last_active_at` forward to prevent 18-hour expiry while active.
    """
    owner_token = (
        request.headers.get("X-Scintila-Owner")
        or request.cookies.get(OWNER_COOKIE)
        or str(uuid.uuid4())
    )
    requested_ws_id = (
        request.headers.get("X-Scintila-Workspace")
        or request.cookies.get(WORKSPACE_COOKIE)
    )

    workspace: WorkspaceModel | None = None
    now = datetime.now(timezone.utc)

    if requested_ws_id:
        stmt = select(WorkspaceModel).where(
            WorkspaceModel.id == requested_ws_id,
            WorkspaceModel.owner_token == owner_token,
        )
        res = await db.execute(stmt)
        workspace = res.scalar_one_or_none()

    if not workspace:
        # Check if owner already has any existing workspace
        stmt = (
            select(WorkspaceModel)
            .where(WorkspaceModel.owner_token == owner_token)
            .order_by(WorkspaceModel.last_active_at.desc())
            .limit(1)
        )
        res = await db.execute(stmt)
        workspace = res.scalar_one_or_none()

    if not workspace:
        # First-time visitor: auto-create "Session 1"
        workspace = WorkspaceModel(
            id=str(uuid.uuid4()),
            owner_token=owner_token,
            name="Session 1",
            last_active_at=now,
        )
        db.add(workspace)
        await db.commit()
        await db.refresh(workspace)
    else:
        # Sliding 18-hour TTL renewal
        workspace.last_active_at = now
        await db.commit()

    set_workspace_cookies(response, owner_token, workspace.id)
    return WorkspaceContext(
        owner_token=owner_token,
        workspace_id=workspace.id,
        workspace_name=workspace.name,
    )


async def touch_workspace_activity(db: AsyncSession, workspace_id: str | None) -> None:
    """Refreshes last_active_at for a workspace when proxy traffic arrives."""
    if not workspace_id:
        return
    await db.execute(
        update(WorkspaceModel)
        .where(WorkspaceModel.id == workspace_id)
        .values(last_active_at=datetime.now(timezone.utc))
    )
    await db.commit()
