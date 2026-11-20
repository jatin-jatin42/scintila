"""Agent Skill/Tool: Inject Latency Rule into a target stream."""
from app.domain.rules import ChaosRule, ChaosActionType, RuleTargetDirection
from app.modules.chaos.registry import global_rule_registry


def inject_latency_tool(
    rule_id: str,
    duration_ms: int,
    direction: str = "server_to_client",
    target_opcode: int | None = None,
) -> dict[str, str | int]:
    """Applies a latency rule to the active chaos engine."""
    rule = ChaosRule(
        id=rule_id,
        action=ChaosActionType.DELAY,
        direction=RuleTargetDirection(direction),
        duration_ms=duration_ms,
        target_opcode=target_opcode,
    )
    global_rule_registry.register(rule)
    return {"status": "success", "rule_id": rule_id, "duration_ms": duration_ms}
