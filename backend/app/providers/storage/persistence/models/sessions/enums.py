from enum import StrEnum


class SessionStatus(StrEnum):
    ACTIVE = "active"
    CLOSED = "closed"
    ABORTED = "aborted"
    ZOMBIE = "zombie"
