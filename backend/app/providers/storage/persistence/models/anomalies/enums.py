from enum import StrEnum


class AnomalySeverity(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class AnomalyType(StrEnum):
    RECONNECT_THRASHING = "reconnect_thrashing"
    ACK_DRIFT = "ack_drift"
    HEARTBEAT_STARVATION = "heartbeat_starvation"
    UNHANDLED_ERROR = "unhandled_error"
    PROTOCOL_VIOLATION = "protocol_violation"
