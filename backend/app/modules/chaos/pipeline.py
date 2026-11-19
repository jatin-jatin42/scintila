"""ChaosPipeline: High-throughput frame mutation and latency pipeline with O(1) fast-path."""
from typing import Any
from app.domain.rules import ChaosActionType
from app.engine.framing.models import ParsedFrame
from app.modules.chaos.actions.base import BaseChaosAction
from app.modules.chaos.actions.delay import DelayAction
from app.modules.chaos.actions.drop import DropAction
from app.modules.chaos.actions.corrupt import CorruptAction
from app.modules.chaos.actions.zombie import ZombieAction
from app.modules.chaos.actions.heartbeat import HeartbeatDropAction
from app.modules.chaos.actions.fragment import FragmentAction
from app.modules.chaos.matchers.evaluator import rule_matches_frame
from app.modules.chaos.registry import global_rule_registry

_ACTIONS: dict[ChaosActionType, BaseChaosAction] = {
    ChaosActionType.DELAY: DelayAction(),
    ChaosActionType.DROP: DropAction(),
    ChaosActionType.CORRUPT: CorruptAction(),
    ChaosActionType.ZOMBIE: ZombieAction(),
    ChaosActionType.HEARTBEAT_DROP: HeartbeatDropAction(),
    ChaosActionType.FRAGMENT: FragmentAction(),
}


class ChaosPipeline:
    @staticmethod
    async def process_frame(
        frame: ParsedFrame,
        session: Any,
    ) -> list[ParsedFrame] | None:
        """
        Processes a frame through active chaos rules.
        - Fast-path: O(1) bypass when no chaos rules are active.
        - Returns list of frames to forward.
        - Returns None if the frame was dropped.
        """
        # Fast path: instant pointer return when zero rules are enabled
        if not global_rule_registry.has_active_rules():
            return [frame]

        active_rules = global_rule_registry.list_all()
        current_frames: list[ParsedFrame] = [frame]

        for rule in active_rules:
            if not rule.enabled:
                continue

            action_handler = _ACTIONS.get(rule.action)
            if not action_handler:
                continue

            next_frames: list[ParsedFrame] = []
            for f in current_frames:
                if rule_matches_frame(rule, f):
                    res = await action_handler.execute(f, session, rule)
                    if res is None:
                        # Dropped by chaos action
                        continue
                    next_frames.extend(res)
                else:
                    next_frames.append(f)

            current_frames = next_frames
            if not current_frames:
                # All frames in this sequence were dropped
                return None

        return current_frames
