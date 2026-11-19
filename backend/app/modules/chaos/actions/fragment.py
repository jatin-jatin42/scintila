"""Fragment Chaos Action: Chops a single frame into multiple RFC 6455 continuation frames (0x0)."""
from typing import Any
from app.domain.frames import Opcode
from app.domain.rules import ChaosRule
from app.engine.framing.models import ParsedFrame
from app.modules.chaos.actions.base import BaseChaosAction


class FragmentAction(BaseChaosAction):
    async def execute(
        self,
        frame: ParsedFrame,
        session: Any,
        rule: ChaosRule,
    ) -> list[ParsedFrame] | None:
        # Control frames (Ping, Pong, Close) cannot be fragmented according to RFC 6455
        if frame.opcode in (Opcode.PING, Opcode.PONG, Opcode.CLOSE) or len(frame.payload) <= 4:
            return [frame]

        payload = frame.payload
        mid = len(payload) // 2
        chunk1 = payload[:mid]
        chunk2 = payload[mid:]

        # Fragment 1: Original opcode, FIN=False
        f1 = ParsedFrame(
            direction=frame.direction,
            opcode=frame.opcode,
            fin=False,
            masked=frame.masked,
            payload_length=len(chunk1),
            payload=chunk1,
            masking_key=frame.masking_key,
        )

        # Fragment 2: CONTINUATION opcode (0x0), FIN=True
        f2 = ParsedFrame(
            direction=frame.direction,
            opcode=Opcode.CONTINUATION,
            fin=True,
            masked=frame.masked,
            payload_length=len(chunk2),
            payload=chunk2,
            masking_key=frame.masking_key,
        )

        return [f1, f2]
