"""HTTP Router: System Settings & Dynamic Proxy Configuration stored in PostgreSQL."""
import json
from datetime import datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.config import settings
from app.core.logging import logger
from app.providers.storage.persistence.database import get_db_session
from app.providers.storage.persistence.models.settings.setting_model import SystemSettingModel
from app.providers.storage.persistence.spooler import global_frame_spooler

router = APIRouter(prefix="/settings", tags=["Settings"])

DEFAULT_CONFIG: list[dict[str, Any]] = [
    {
        "key": "target_ws_url",
        "value": "ws://localhost:3000",
        "value_type": "string",
        "category": "proxy",
        "description": "Target upstream WebSocket server URL to which Scintila proxies connections",
    },
    {
        "key": "proxy_port",
        "value": str(settings.PROXY_PORT),
        "value_type": "int",
        "category": "proxy",
        "description": "Local TCP port on which Scintila listens for incoming RFC 6455 connections",
    },
    {
        "key": "max_frame_size",
        "value": str(settings.MAX_FRAME_SIZE),
        "value_type": "int",
        "category": "security",
        "description": "Maximum WebSocket frame payload size in bytes before dropping connection (DoS limit)",
    },
    {
        "key": "max_handshake_size",
        "value": str(settings.MAX_HANDSHAKE_SIZE),
        "value_type": "int",
        "category": "security",
        "description": "Maximum HTTP upgrade request header size in bytes",
    },
    {
        "key": "redact_sensitive_data",
        "value": "true" if settings.REDACT_SENSITIVE_DATA else "false",
        "value_type": "bool",
        "category": "security",
        "description": "Mask passwords, bearer tokens, API keys, and sensitive fields in live telemetry",
    },
    {
        "key": "record_all_sessions",
        "value": "true" if settings.RECORD_ALL_SESSIONS else "false",
        "value_type": "bool",
        "category": "spooler",
        "description": "Automatically persist all client sessions and frames into PostgreSQL",
    },
    {
        "key": "spooler_batch_size",
        "value": str(settings.SPOOLER_BATCH_SIZE),
        "value_type": "int",
        "category": "spooler",
        "description": "Bulk batch size for batch frame database commits",
    },
    {
        "key": "spooler_flush_interval_ms",
        "value": str(settings.SPOOLER_FLUSH_INTERVAL_MS),
        "value_type": "int",
        "category": "spooler",
        "description": "Maximum delay in milliseconds before flushing pending frames to database",
    },
    {
        "key": "spooler_max_queue_size",
        "value": str(settings.SPOOLER_MAX_QUEUE_SIZE),
        "value_type": "int",
        "category": "spooler",
        "description": "In-memory queue buffer capacity for uncommitted frames",
    },
    {
        "key": "max_delay_queue_size",
        "value": str(settings.MAX_DELAY_QUEUE_SIZE),
        "value_type": "int",
        "category": "network",
        "description": "Max pending delayed frames before engaging TCP backpressure",
    },
]


def cast_value(val_str: str, val_type: str) -> Any:
    if val_type == "int":
        try:
            return int(val_str)
        except ValueError:
            return 0
    elif val_type == "bool":
        return val_str.lower() in ("true", "1", "yes", "t")
    elif val_type == "json":
        try:
            return json.loads(val_str)
        except Exception:
            return {}
    return val_str


class SettingItemDTO(BaseModel):
    key: str
    value: Any
    raw_value: str
    value_type: str
    category: str
    description: str | None
    updated_at: datetime | None


class SettingsListResponse(BaseModel):
    settings: list[SettingItemDTO]
    flat: dict[str, Any]


class UpdateSettingsRequest(BaseModel):
    target_ws_url: str | None = Field(None, description="Upstream WebSocket URL")
    proxy_port: int | None = Field(None, description="Local ingress port")
    max_frame_size: int | None = Field(None, description="Max frame payload limit (bytes)")
    max_handshake_size: int | None = Field(None, description="Max handshake header limit (bytes)")
    redact_sensitive_data: bool | None = Field(None, description="Redact tokens and passwords in telemetry")
    record_all_sessions: bool | None = Field(None, description="Persist all sessions to PostgreSQL")
    spooler_batch_size: int | None = Field(None, description="Batch commit size")
    spooler_flush_interval_ms: int | None = Field(None, description="Flush delay ms")
    spooler_max_queue_size: int | None = Field(None, description="Queue buffer capacity")
    max_delay_queue_size: int | None = Field(None, description="Max pending delay frames")


async def ensure_default_settings(db: AsyncSession) -> None:
    """Seeds default system settings into PostgreSQL if not already present, and hydrates runtime config."""
    result = await db.execute(select(SystemSettingModel))
    rows = result.scalars().all()
    existing_keys = {r.key for r in rows}

    added = False
    for item in DEFAULT_CONFIG:
        if item["key"] not in existing_keys:
            model = SystemSettingModel(
                key=item["key"],
                value=item["value"],
                value_type=item["value_type"],
                category=item["category"],
                description=item["description"],
            )
            db.add(model)
            rows.append(model)
            added = True
    if added:
        await db.commit()

    # Hydrate in-memory settings from PostgreSQL on startup
    for row in rows:
        apply_setting_to_runtime(row.key, cast_value(row.value, row.value_type))


def apply_setting_to_runtime(key: str, val: Any, request: Request | None = None) -> None:
    """Applies changed configuration to runtime settings and active ProxyServer."""
    if key == "target_ws_url":
        settings.TARGET_WS_URL = str(val)
        if request and hasattr(request.app.state, "proxy_server"):
            request.app.state.proxy_server.target_ws_url = str(val)
        logger.info(f"[Settings] Runtime target_ws_url updated: {val}")
    elif key == "proxy_port":
        settings.PROXY_PORT = int(val)
        if request and hasattr(request.app.state, "proxy_server"):
            request.app.state.proxy_server.port = int(val)
    elif key == "max_frame_size":
        settings.MAX_FRAME_SIZE = int(val)
    elif key == "max_handshake_size":
        settings.MAX_HANDSHAKE_SIZE = int(val)
    elif key == "redact_sensitive_data":
        settings.REDACT_SENSITIVE_DATA = bool(val)
    elif key == "record_all_sessions":
        settings.RECORD_ALL_SESSIONS = bool(val)
        if request and hasattr(request.app.state, "proxy_server"):
            request.app.state.proxy_server.record_sessions = bool(val)
    elif key == "spooler_batch_size":
        settings.SPOOLER_BATCH_SIZE = int(val)
        global_frame_spooler.batch_size = int(val)
    elif key == "spooler_flush_interval_ms":
        settings.SPOOLER_FLUSH_INTERVAL_MS = int(val)
        global_frame_spooler.flush_interval = int(val) / 1000.0
    elif key == "spooler_max_queue_size":
        settings.SPOOLER_MAX_QUEUE_SIZE = int(val)
    elif key == "max_delay_queue_size":
        settings.MAX_DELAY_QUEUE_SIZE = int(val)


async def _fetch_settings_response(db: AsyncSession) -> SettingsListResponse:
    stmt = select(SystemSettingModel).order_by(SystemSettingModel.category, SystemSettingModel.key)
    result = await db.execute(stmt)
    rows = result.scalars().all()

    items: list[SettingItemDTO] = []
    flat: dict[str, Any] = {}

    for row in rows:
        typed_val = cast_value(row.value, row.value_type)
        flat[row.key] = typed_val
        items.append(
            SettingItemDTO(
                key=row.key,
                value=typed_val,
                raw_value=row.value,
                value_type=row.value_type,
                category=row.category,
                description=row.description,
                updated_at=row.updated_at,
            )
        )

    return SettingsListResponse(settings=items, flat=flat)


@router.get("", response_model=SettingsListResponse)
async def get_settings(db: AsyncSession = Depends(get_db_session)) -> SettingsListResponse:
    """Returns all system settings and configuration directly from PostgreSQL."""
    await ensure_default_settings(db)
    return await _fetch_settings_response(db)


@router.patch("", response_model=SettingsListResponse)
async def update_settings(
    payload: UpdateSettingsRequest,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> SettingsListResponse:
    """Updates configuration parameters in PostgreSQL and applies them to active runtime."""
    await ensure_default_settings(db)
    updates = payload.model_dump(exclude_unset=True)

    for k, v in updates.items():
        if v is None:
            continue
        model = await db.get(SystemSettingModel, k)
        val_str = "true" if v is True else "false" if v is False else str(v)
        if model:
            model.value = val_str
            model.updated_at = datetime.now(timezone.utc)
        else:
            meta = next((d for d in DEFAULT_CONFIG if d["key"] == k), None)
            model = SystemSettingModel(
                key=k,
                value=val_str,
                value_type="bool" if isinstance(v, bool) else "int" if isinstance(v, int) else "string",
                category=meta["category"] if meta else "proxy",
                description=meta["description"] if meta else None,
            )
            db.add(model)

        apply_setting_to_runtime(k, v, request)

    await db.commit()
    return await _fetch_settings_response(db)


@router.post("/reset", response_model=SettingsListResponse)
async def reset_settings(
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> SettingsListResponse:
    """Resets all configuration parameters in PostgreSQL to factory defaults."""
    for item in DEFAULT_CONFIG:
        model = await db.get(SystemSettingModel, item["key"])
        if model:
            model.value = item["value"]
            model.updated_at = datetime.now(timezone.utc)
        else:
            model = SystemSettingModel(
                key=item["key"],
                value=item["value"],
                value_type=item["value_type"],
                category=item["category"],
                description=item["description"],
            )
            db.add(model)
        val = cast_value(item["value"], item["value_type"])
        apply_setting_to_runtime(item["key"], val, request)

    await db.commit()
    return await _fetch_settings_response(db)
