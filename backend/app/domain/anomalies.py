"""Domain models for stream anomalies and diagnostic reports."""
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum


class AnomalySeverity(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


@dataclass
class AnomalyReport:
    id: str
    session_id: str
    title: str
    description: str
    severity: AnomalySeverity
    detected_at: datetime
    suggested_action: str
