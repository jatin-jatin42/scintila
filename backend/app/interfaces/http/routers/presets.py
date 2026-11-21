"""HTTP Router: User-Configurable WebSocket Client Presets (CRUD)."""
import json
import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, delete, func
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.providers.storage.persistence.database import get_db_session
from app.providers.storage.persistence.models.presets.preset_model import ClientPresetModel

router = APIRouter(prefix="/presets", tags=["Client Presets"])


class ClientPresetDTO(BaseModel):
    id: str
    name: str
    subprotocol: str
    payload: str
    description: str | None = None
    is_system: bool = False


class ClientPresetCreateDTO(BaseModel):
    name: str = Field(..., min_length=1, max_length=128)
    subprotocol: str = Field(default="graphql-transport-ws", max_length=64)
    payload: str = Field(..., min_length=1)
    description: str | None = Field(default=None, max_length=255)


class ClientPresetUpdateDTO(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=128)
    subprotocol: str | None = Field(default=None, max_length=64)
    payload: str | None = Field(default=None, min_length=1)
    description: str | None = Field(default=None, max_length=255)


DEFAULT_SEED_PRESETS = [
    {
        "name": "GraphQL Connection Init",
        "subprotocol": "graphql-transport-ws",
        "payload": json.dumps({"type": "connection_init", "payload": {}}, indent=2),
        "description": "Standard graphql-transport-ws handshake initialization",
        "is_system": True,
    },
    {
        "name": "GraphQL Ping",
        "subprotocol": "graphql-transport-ws",
        "payload": json.dumps({"type": "ping"}, indent=2),
        "description": "Application-level keepalive ping",
        "is_system": True,
    },
    {
        "name": "Sample JSON Echo",
        "subprotocol": "none",
        "payload": json.dumps({"event": "echo", "timestamp": 1700000000}, indent=2),
        "description": "Raw RFC 6455 JSON message",
        "is_system": True,
    },
]


async def ensure_default_presets(db: AsyncSession, workspace_id: str) -> None:
    """Seeds starter presets for a workspace if it has none yet."""
    count_res = await db.execute(
        select(func.count(ClientPresetModel.id)).where(
            ClientPresetModel.workspace_id == workspace_id
        )
    )
    count = count_res.scalar_one_or_none() or 0
    if count == 0:
        for item in DEFAULT_SEED_PRESETS:
            preset = ClientPresetModel(
                id=str(uuid.uuid4()),
                workspace_id=workspace_id,
                name=item["name"],
                subprotocol=item["subprotocol"],
                payload=item["payload"],
                description=item["description"],
                is_system=item["is_system"],
            )
            db.add(preset)
        await db.commit()


@router.get("", response_model=list[ClientPresetDTO])
async def list_presets(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> list[ClientPresetDTO]:
    """Retrieves all user-configured and starter payload presets for the active workspace."""
    await ensure_default_presets(db, ctx.workspace_id)
    stmt = (
        select(ClientPresetModel)
        .where(ClientPresetModel.workspace_id == ctx.workspace_id)
        .order_by(ClientPresetModel.created_at.asc())
    )
    result = await db.execute(stmt)
    models = result.scalars().all()
    return [
        ClientPresetDTO(
            id=m.id,
            name=m.name,
            subprotocol=m.subprotocol,
            payload=m.payload,
            description=m.description,
            is_system=m.is_system,
        )
        for m in models
    ]


@router.post("", response_model=ClientPresetDTO, status_code=201)
async def create_preset(
    dto: ClientPresetCreateDTO,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> ClientPresetDTO:
    """Creates a new persisted payload preset in the active workspace."""
    preset = ClientPresetModel(
        id=str(uuid.uuid4()),
        workspace_id=ctx.workspace_id,
        name=dto.name.strip(),
        subprotocol=dto.subprotocol.strip(),
        payload=dto.payload,
        description=dto.description.strip() if dto.description else None,
        is_system=False,
    )
    db.add(preset)
    await db.commit()
    await db.refresh(preset)
    return ClientPresetDTO(
        id=preset.id,
        name=preset.name,
        subprotocol=preset.subprotocol,
        payload=preset.payload,
        description=preset.description,
        is_system=preset.is_system,
    )


@router.patch("/{preset_id}", response_model=ClientPresetDTO)
async def update_preset(
    preset_id: str,
    dto: ClientPresetUpdateDTO,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> ClientPresetDTO:
    """Updates an existing payload preset in the active workspace."""
    stmt = select(ClientPresetModel).where(
        ClientPresetModel.id == preset_id,
        ClientPresetModel.workspace_id == ctx.workspace_id,
    )
    res = await db.execute(stmt)
    preset = res.scalar_one_or_none()
    if not preset:
        raise HTTPException(status_code=404, detail="Preset not found")

    if dto.name is not None:
        preset.name = dto.name.strip()
    if dto.subprotocol is not None:
        preset.subprotocol = dto.subprotocol.strip()
    if dto.payload is not None:
        preset.payload = dto.payload
    if dto.description is not None:
        preset.description = dto.description.strip() if dto.description else None

    await db.commit()
    await db.refresh(preset)
    return ClientPresetDTO(
        id=preset.id,
        name=preset.name,
        subprotocol=preset.subprotocol,
        payload=preset.payload,
        description=preset.description,
        is_system=preset.is_system,
    )


@router.delete("/{preset_id}", status_code=204)
async def delete_preset(
    preset_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> None:
    """Deletes a payload preset in the active workspace."""
    stmt = delete(ClientPresetModel).where(
        ClientPresetModel.id == preset_id,
        ClientPresetModel.workspace_id == ctx.workspace_id,
    )
    res = await db.execute(stmt)
    if res.rowcount == 0:
        raise HTTPException(status_code=404, detail="Preset not found")
    await db.commit()
