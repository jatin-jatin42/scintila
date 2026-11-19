"""Heartbeat Drop Action: Suppresses WebSocket Ping (0x9) and Pong (0xA) heartbeats."""
from typing import Any
from app.domain.frames import Opcode
from app.domain.rules import ChaosRule
from app.engine.framing.models import ParsedFrame
from app.modules.chaos.actions.base import BaseChaosAction


class HeartbeatDropAction(BaseChaosAction):
    async def execute(
        self,
        frame: ParsedFrame,
        session: Any,
        rule: ChaosRule,
    ) -> list[ParsedFrame] | None:
        if frame.opcode in (Opcode.PING, Opcode.PONG):
            return None
        return [frame]
