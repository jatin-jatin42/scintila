"""Drop Chaos Action: Silently drops the matching frame."""
from typing import Any
from app.domain.rules import ChaosRule
from app.engine.framing.models import ParsedFrame
from app.modules.chaos.actions.base import BaseChaosAction


class DropAction(BaseChaosAction):
    async def execute(
        self,
        frame: ParsedFrame,
        session: Any,
        rule: ChaosRule,
    ) -> list[ParsedFrame] | None:
        # Returning None instructs the forwarding loop to discard this frame
        return None
