"""Zombie Chaos Action: Simulates silent TCP half-open connection drop."""
from typing import Any
from app.domain.rules import ChaosRule
from app.engine.framing.models import ParsedFrame
from app.modules.chaos.actions.base import BaseChaosAction


class ZombieAction(BaseChaosAction):
    async def execute(
        self,
        frame: ParsedFrame,
        session: Any,
        rule: ChaosRule,
    ) -> list[ParsedFrame] | None:
        # Marks the session as a zombie. The forwarding loop will stop sending any future frames
        # without closing the TCP socket or sending a TCP FIN / RST packet.
        if hasattr(session, "is_zombie"):
            session.is_zombie = True
        return None
