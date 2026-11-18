"""Base Matcher Interface for Chaos Rules."""
from abc import ABC, abstractmethod
from app.engine.framing.models import ParsedFrame


class BaseMatcher(ABC):
    @abstractmethod
    def matches(self, frame: ParsedFrame) -> bool:
        """Returns True if the frame satisfies the match criteria."""
        pass
