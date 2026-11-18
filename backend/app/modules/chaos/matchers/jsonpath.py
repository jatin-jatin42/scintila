"""JSONPath and JSON Field Matcher."""
import json
from typing import Any
from app.engine.framing.models import ParsedFrame
from app.modules.chaos.matchers.base import BaseMatcher


class JsonFieldMatcher(BaseMatcher):
    def __init__(self, path: str, expected_value: Any):
        self.path = path.split(".")
        self.expected_value = expected_value

    def matches(self, frame: ParsedFrame) -> bool:
        if not frame.payload:
            return False

        try:
            data = json.loads(frame.payload.decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            return False

        # Traverse nested keys (e.g. payload.data.orderStatus)
        curr = data
        for key in self.path:
            if isinstance(curr, dict) and key in curr:
                curr = curr[key]
            else:
                return False

        return curr == self.expected_value
