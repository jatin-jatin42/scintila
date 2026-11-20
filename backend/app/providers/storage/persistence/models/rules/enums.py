from enum import StrEnum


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


class MatcherType(StrEnum):
    ALL = "all"
    JSONPATH = "jsonpath"
    REGEX = "regex"
    OPCODE = "opcode"
