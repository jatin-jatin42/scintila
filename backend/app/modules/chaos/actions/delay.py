"""Delay Chaos Action: Injects latency / jitter with TCP backpressure management."""
import asyncio
from typing import Any
from app.domain.rules import ChaosRule
from app.engine.framing.models import ParsedFrame
from app.modules.chaos.actions.base import BaseChaosAction


class DelayAction(BaseChaosAction):
    async def execute(
        self,
        frame: ParsedFrame,
        session: Any,
        rule: ChaosRule,
    ) -> list[ParsedFrame] | None:
        if rule.duration_ms > 0:
            if hasattr(session, "wait_for_delay_backpressure"):
                await session.wait_for_delay_backpressure()
                session.increment_delayed_frame()
                try:
                    await asyncio.sleep(rule.duration_ms / 1000.0)
                finally:
                    session.decrement_delayed_frame()
            else:
                await asyncio.sleep(rule.duration_ms / 1000.0)
        return [frame]
