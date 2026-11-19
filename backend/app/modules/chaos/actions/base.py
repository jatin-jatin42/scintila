"""Base Chaos Action Interface."""
from abc import ABC, abstractmethod
from typing import Any
from app.domain.rules import ChaosRule
from app.engine.framing.models import ParsedFrame


class BaseChaosAction(ABC):
    @abstractmethod
    async def execute(
        self,
        frame: ParsedFrame,
        session: Any,
        rule: ChaosRule,
    ) -> list[ParsedFrame] | None:
        """
        Executes chaos mutation or latency on the frame.
        - Returns a list of ParsedFrame to forward (1 or more if fragmented).
        - Returns None if the frame should be dropped.
        """
        pass
