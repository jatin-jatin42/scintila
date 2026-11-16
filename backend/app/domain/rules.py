"""Domain models for Chaos injection rules and actions."""
from dataclasses import dataclass
from enum import StrEnum
from typing import Any


class ChaosActionType(StrEnum):
    DELAY = "delay"
    DROP = "drop"
    CORRUPT = "corrupt"
    ZOMBIE = "zombie"
    HEARTBEAT_DROP = "heartbeat_drop"
    FRAGMENT = "fragment"


class RuleTargetDirection(StrEnum):
    CLIENT_TO_SERVER = "client_to_server"
    SERVER_TO_CLIENT = "server_to_client"
    BOTH = "both"


@dataclass
class ChaosRule:
    id: str
    action: ChaosActionType
    direction: RuleTargetDirection
    duration_ms: int = 0
    target_opcode: int | None = None
    json_path_filter: str | None = None
    expected_value: Any = None
    enabled: bool = True
