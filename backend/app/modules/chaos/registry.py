"""Thread-safe Chaos Rule Registry with O(1) active rule detection."""
from threading import Lock
from app.domain.rules import ChaosRule


class ChaosRuleRegistry:
    def __init__(self):
        self._rules: dict[str, ChaosRule] = {}
        self._enabled_count: int = 0
        self._lock = Lock()

    def register(self, rule: ChaosRule) -> None:
        with self._lock:
            existing = self._rules.get(rule.id)
            if existing and existing.enabled:
                self._enabled_count -= 1

            self._rules[rule.id] = rule
            if rule.enabled:
                self._enabled_count += 1

    def remove(self, rule_id: str) -> bool:
        with self._lock:
            removed = self._rules.pop(rule_id, None)
            if removed and removed.enabled:
                self._enabled_count -= 1
            return removed is not None

    def get(self, rule_id: str) -> ChaosRule | None:
        with self._lock:
            return self._rules.get(rule_id)

    def list_all(self) -> list[ChaosRule]:
        with self._lock:
            return list(self._rules.values())

    def has_active_rules(self) -> bool:
        """O(1) check to see if any chaos rules are currently active."""
        return self._enabled_count > 0

    def clear(self) -> None:
        with self._lock:
            self._rules.clear()
            self._enabled_count = 0


global_rule_registry = ChaosRuleRegistry()
