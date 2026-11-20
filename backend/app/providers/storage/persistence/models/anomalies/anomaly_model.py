"""AnomalyModel: Persisted diagnostic findings and anomalies detected in streams."""
from typing import TYPE_CHECKING, Any
from sqlalchemy import String, ForeignKey, Text, JSON, Enum as SQLEnum, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.providers.storage.persistence.base import Base, UUIDPrimaryKeyMixin, TimestampMixin
from app.providers.storage.persistence.models.anomalies.enums import AnomalySeverity, AnomalyType

if TYPE_CHECKING:
    from app.providers.storage.persistence.models.sessions.session_model import SessionModel


class AnomalyModel(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """
    Stores stream diagnostic results, detected connection loops, and latency degradation events.
    """
    __tablename__ = "anomalies"

    workspace_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
        comment="Owning workspace ID for multi-tenant isolation",
    )

    session_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("sessions.id", ondelete="CASCADE"),
        nullable=False,
        comment="Reference to the affected session",
    )
    anomaly_type: Mapped[AnomalyType] = mapped_column(
        SQLEnum(AnomalyType, name="anomaly_type_enum", native_enum=False),
        nullable=False,
        comment="Category of the detected issue",
    )
    severity: Mapped[AnomalySeverity] = mapped_column(
        SQLEnum(AnomalySeverity, name="anomaly_severity_enum", native_enum=False),
        default=AnomalySeverity.MEDIUM,
        nullable=False,
        comment="Impact level of the anomaly",
    )
    title: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="Summary headline of the issue",
    )
    description: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        comment="Detailed technical explanation and evidence",
    )
    evidence_frame_ids: Mapped[list[str] | None] = mapped_column(
        JSON,
        nullable=True,
        comment="List of frame UUIDs that substantiate the finding",
    )
    suggested_action: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
        comment="Recommended client-side or server-side fix",
    )

    # Relationships
    session: Mapped["SessionModel"] = relationship(
        "SessionModel",
        back_populates="anomalies",
    )

    __table_args__ = (
        Index("idx_anomalies_session_id", "session_id"),
        Index("idx_anomalies_severity", "severity"),
    )
