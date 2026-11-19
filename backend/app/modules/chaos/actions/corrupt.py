"""Corrupt Chaos Action: Mutates payload to test client deserialization error handling."""
from typing import Any
from app.domain.rules import ChaosRule
from app.engine.framing.models import ParsedFrame
from app.modules.chaos.actions.base import BaseChaosAction


class CorruptAction(BaseChaosAction):
    async def execute(
        self,
        frame: ParsedFrame,
        session: Any,
        rule: ChaosRule,
    ) -> list[ParsedFrame] | None:
        # Prepend invalid JSON and truncate payload to simulate mangled transmission
        corrupted = b'{"malformed_syntax": ' + frame.payload[:max(1, len(frame.payload) // 2)]
        frame.payload = corrupted
        frame.payload_length = len(corrupted)
        return [frame]
