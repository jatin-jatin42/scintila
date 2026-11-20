"""HTTP Router: Chaos Rules Management with PostgreSQL Persistence."""
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.logging import logger
from app.core.workspace import WorkspaceContext, get_workspace_context
from app.domain.rules import ChaosRule, ChaosActionType, RuleTargetDirection
from app.modules.chaos.registry import global_rule_registry
from app.providers.storage.persistence.database import get_db_session
from app.providers.storage.persistence.models.rules.chaos_rule_model import ChaosRuleModel
from app.providers.storage.persistence.models.rules.enums import (
    ChaosActionType as PersistActionType,
    RuleTargetDirection as PersistDirection,
    MatcherType as PersistMatcherType,
)

router = APIRouter(prefix="/rules", tags=["Chaos Rules"])


class ChaosRuleDTO(BaseModel):
    id: str = Field(..., description="Unique rule ID")
    action: Literal["delay", "drop", "corrupt", "zombie", "heartbeat_drop", "fragment"]
    direction: Literal["client_to_server", "server_to_client", "both"]
    duration_ms: int = 0
    target_opcode: int | None = None
    enabled: bool = True


class ChaosRulePatchDTO(BaseModel):
    enabled: bool | None = None
    duration_ms: int | None = None
    direction: Literal["client_to_server", "server_to_client", "both"] | None = None
    target_opcode: int | None = None


@router.get("", response_model=list[ChaosRuleDTO])
async def list_rules(
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> list[ChaosRuleDTO]:
    """Retrieves chaos engineering rules scoped to the active workspace."""
    try:
        stmt = (
            select(ChaosRuleModel)
            .where(ChaosRuleModel.workspace_id == ctx.workspace_id)
            .order_by(ChaosRuleModel.created_at.desc())
        )
        result = await db.execute(stmt)
        models = result.scalars().all()

        for m in models:
            domain_rule = ChaosRule(
                id=m.id,
                action=ChaosActionType(m.action.value),
                direction=RuleTargetDirection(m.direction.value),
                duration_ms=m.duration_ms,
                target_opcode=m.target_opcode,
                enabled=m.enabled,
            )
            global_rule_registry.register(domain_rule)

        return [
            ChaosRuleDTO(
                id=m.id,
                action=m.action.value,  # type: ignore
                direction=m.direction.value,  # type: ignore
                duration_ms=m.duration_ms,
                target_opcode=m.target_opcode,
                enabled=m.enabled,
            )
            for m in models
        ]
    except Exception as e:
        logger.warning(f"[ChaosRules] Could not query database, falling back to memory registry: {e}")

    # Fallback to in-memory registry
    memory_rules = global_rule_registry.list_all()
    return [
        ChaosRuleDTO(
            id=r.id,
            action=str(r.action),  # type: ignore
            direction=str(r.direction),  # type: ignore
            duration_ms=r.duration_ms,
            target_opcode=r.target_opcode,
            enabled=r.enabled,
        )
        for r in memory_rules
    ]


@router.post("", response_model=ChaosRuleDTO, status_code=201)
async def create_rule(
    dto: ChaosRuleDTO,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> ChaosRuleDTO:
    """Creates a new chaos rule in the active workspace."""
    # 1. Update in-memory registry for low-latency frame evaluation
    domain_rule = ChaosRule(
        id=dto.id,
        action=ChaosActionType(dto.action),
        direction=RuleTargetDirection(dto.direction),
        duration_ms=dto.duration_ms,
        target_opcode=dto.target_opcode,
        enabled=dto.enabled,
    )
    global_rule_registry.register(domain_rule)

    # 2. Persist to PostgreSQL
    try:
        existing = await db.get(ChaosRuleModel, dto.id)
        if existing:
            existing.workspace_id = ctx.workspace_id
            existing.action = PersistActionType(dto.action)
            existing.direction = PersistDirection(dto.direction)
            existing.duration_ms = dto.duration_ms
            existing.target_opcode = dto.target_opcode
            existing.enabled = dto.enabled
        else:
            rule_model = ChaosRuleModel(
                id=dto.id,
                workspace_id=ctx.workspace_id,
                name=f"Chaos Rule {dto.id}",
                description=f"Action: {dto.action} on {dto.direction}",
                action=PersistActionType(dto.action),
                direction=PersistDirection(dto.direction),
                duration_ms=dto.duration_ms,
                target_opcode=dto.target_opcode,
                matcher_type=PersistMatcherType.ALL,
                enabled=dto.enabled,
            )
            db.add(rule_model)
        await db.commit()
    except Exception as e:
        logger.warning(f"[ChaosRules] Failed to persist rule {dto.id} to PostgreSQL: {e}")

    return dto


@router.patch("/{rule_id}", response_model=ChaosRuleDTO)
async def patch_rule(
    rule_id: str,
    patch: ChaosRulePatchDTO,
    db: AsyncSession = Depends(get_db_session),
) -> ChaosRuleDTO:
    """Updates rule status or parameters in PostgreSQL and runtime registry."""
    existing_mem = global_rule_registry.get(rule_id)
    existing_db = None

    try:
        existing_db = await db.get(ChaosRuleModel, rule_id)
    except Exception as e:
        logger.warning(f"[ChaosRules] Could not load rule {rule_id} from DB: {e}")

    if not existing_mem and not existing_db:
        raise HTTPException(status_code=404, detail="Rule not found")

    new_action = existing_db.action.value if existing_db else existing_mem.action.value  # type: ignore
    new_dir = patch.direction or (existing_db.direction.value if existing_db else existing_mem.direction.value)  # type: ignore
    new_dur = patch.duration_ms if patch.duration_ms is not None else (existing_db.duration_ms if existing_db else existing_mem.duration_ms)  # type: ignore
    new_opcode = patch.target_opcode if patch.target_opcode is not None else (existing_db.target_opcode if existing_db else existing_mem.target_opcode)  # type: ignore
    new_enabled = patch.enabled if patch.enabled is not None else (existing_db.enabled if existing_db else existing_mem.enabled)  # type: ignore

    # Update in-memory registry
    updated_rule = ChaosRule(
        id=rule_id,
        action=ChaosActionType(new_action),
        direction=RuleTargetDirection(new_dir),
        duration_ms=new_dur,
        target_opcode=new_opcode,
        enabled=new_enabled,
    )
    global_rule_registry.register(updated_rule)

    # Update in PostgreSQL
    if existing_db:
        try:
            existing_db.direction = PersistDirection(new_dir)
            existing_db.duration_ms = new_dur
            existing_db.target_opcode = new_opcode
            existing_db.enabled = new_enabled
            await db.commit()
        except Exception as e:
            logger.warning(f"[ChaosRules] Failed to update rule in DB: {e}")

    return ChaosRuleDTO(
        id=updated_rule.id,
        action=str(updated_rule.action),
        direction=str(updated_rule.direction),
        duration_ms=updated_rule.duration_ms,
        target_opcode=updated_rule.target_opcode,
        enabled=updated_rule.enabled,
    )


@router.delete("/{rule_id}", status_code=204)
async def delete_rule(
    rule_id: str,
    ctx: WorkspaceContext = Depends(get_workspace_context),
    db: AsyncSession = Depends(get_db_session),
) -> None:
    """Deletes a rule permanently from PostgreSQL and unregisters from active pipeline."""
    deleted_mem = global_rule_registry.remove(rule_id)

    try:
        stmt = delete(ChaosRuleModel).where(
            ChaosRuleModel.id == rule_id,
            ChaosRuleModel.workspace_id == ctx.workspace_id,
        )
        result = await db.execute(stmt)
        await db.commit()
        db_deleted = result.rowcount > 0  # type: ignore
    except Exception as e:
        logger.warning(f"[ChaosRules] Failed to delete rule {rule_id} from DB: {e}")
        db_deleted = False

    if not deleted_mem and not db_deleted:
        raise HTTPException(status_code=404, detail="Rule not found")
