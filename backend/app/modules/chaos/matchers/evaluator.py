"""Evaluates whether an active ChaosRule applies to a ParsedFrame."""
from app.domain.rules import ChaosRule, RuleTargetDirection
from app.engine.framing.models import ParsedFrame
from app.modules.chaos.matchers.jsonpath import JsonFieldMatcher


def rule_matches_frame(rule: ChaosRule, frame: ParsedFrame) -> bool:
    if not rule.enabled:
        return False

    # 1. Direction check
    if rule.direction != RuleTargetDirection.BOTH:
        if str(rule.direction) != str(frame.direction):
            return False

    # 2. Target Opcode check
    if rule.target_opcode is not None:
        if int(frame.opcode) != rule.target_opcode:
            return False

    # 3. Payload Matcher check (if configured)
    if rule.json_path_filter and rule.expected_value is not None:
        matcher = JsonFieldMatcher(rule.json_path_filter, rule.expected_value)
        if not matcher.matches(frame):
            return False

    return True
