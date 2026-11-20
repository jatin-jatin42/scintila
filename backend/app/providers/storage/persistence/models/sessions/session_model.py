"""SessionModel: Represents an active or completed WebSocket proxy session."""
from datetime import datetime
from typing import TYPE_CHECKING
from sqlalchemy import String, Integer, BigInteger, Boolean, DateTime, ForeignKey, Enum as SQLEnum, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.providers.storage.persistence.base import Base, UUIDPrimaryKeyMixin, TimestampMixin
from app.providers.storage.persistence.models.sessions.enums import SessionStatus

if TYPE_CHECKING:
    from app.providers.storage.persistence.models.frames.frame_record_model import FrameRecordModel
    from app.providers.storage.persistence.models.anomalies.anomaly_model import AnomalyModel


class SessionModel(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """
    Tracks lifecycle, byte throughput, and termination state of a WebSocket duplex connection.
    """
    __tablename__ = "sessions"

    workspace_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
        comment="Owning workspace ID for multi-tenant isolation",
    )

    client_ip: Mapped[str] = mapped_column(
        String(45),
        nullable=False,
        comment="Client IPv4 or IPv6 address",
    )
    client_port: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        comment="Client ephemeral source port",
    )
    target_url: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="Target upstream WebSocket URI (e.g., ws://backend:3000/graphql)",
    )
    subprotocol: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        comment="Negotiated WebSocket subprotocol (e.g., graphql-transport-ws)",
    )
    status: Mapped[SessionStatus] = mapped_column(
        SQLEnum(SessionStatus, name="session_status_enum", native_enum=False),
        default=SessionStatus.ACTIVE,
        nullable=False,
        comment="Current operational state of the session",
    )
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        comment="Timestamp when the HTTP 101 upgrade handshake succeeded",
    )
    ended_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        comment="Timestamp when the socket closed or was terminated",
    )
    duration_ms: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
        comment="Total connection lifetime in milliseconds",
    )
    frames_c2s: Mapped[int] = mapped_column(
        BigInteger,
        default=0,
        nullable=False,
        comment="Number of client-to-server frames transferred",
    )
    frames_s2c: Mapped[int] = mapped_column(
        BigInteger,
        default=0,
        nullable=False,
        comment="Number of server-to-client frames transferred",
    )
    bytes_transferred: Mapped[int] = mapped_column(
        BigInteger,
        default=0,
        nullable=False,
        comment="Total bytes transferred across both directions",
    )
    close_code: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
        comment="RFC 6455 close status code (1000=Normal, 1006=Abnormal drop, etc.)",
    )
    close_reason: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
        comment="Close frame human-readable reason string",
    )
    is_recorded: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
        comment="Whether frames of this session are persisted for offline replay",
    )

    # Relationships
    frames: Mapped[list["FrameRecordModel"]] = relationship(
        "FrameRecordModel",
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="FrameRecordModel.sequence_num",
    )
    anomalies: Mapped[list["AnomalyModel"]] = relationship(
        "AnomalyModel",
        back_populates="session",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("idx_sessions_started_at", "started_at"),
        Index("idx_sessions_status", "status"),
        Index("idx_sessions_is_recorded", "is_recorded"),
    )
