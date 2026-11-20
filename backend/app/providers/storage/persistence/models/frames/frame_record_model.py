"""FrameRecordModel: Persists individual WebSocket frames for recorded sessions."""
from datetime import datetime
from typing import TYPE_CHECKING, Any
from sqlalchemy import String, Integer, BigInteger, Boolean, DateTime, ForeignKey, Text, JSON, Enum as SQLEnum, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.providers.storage.persistence.base import Base, UUIDPrimaryKeyMixin, TimestampMixin
from app.providers.storage.persistence.models.frames.enums import FrameDirection, Opcode

if TYPE_CHECKING:
    from app.providers.storage.persistence.models.sessions.session_model import SessionModel


class FrameRecordModel(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """
    Stores individual RFC 6455 frames when a session is flagged for recording.
    """
    __tablename__ = "session_frames"

    session_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("sessions.id", ondelete="CASCADE"),
        nullable=False,
        comment="Reference to the parent session",
    )
    sequence_num: Mapped[int] = mapped_column(
        BigInteger,
        nullable=False,
        comment="Monotonically increasing sequence number within the session",
    )
    direction: Mapped[FrameDirection] = mapped_column(
        SQLEnum(FrameDirection, name="frame_direction_enum", native_enum=False),
        nullable=False,
        comment="Direction of frame transmission",
    )
    opcode: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        comment="RFC 6455 opcode (1=Text, 2=Binary, 8=Close, 9=Ping, 10=Pong)",
    )
    fin: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
        comment="RFC 6455 FIN bit indicating final fragment",
    )
    masked: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        comment="Whether the incoming frame was XOR masked",
    )
    payload_length: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        comment="Byte length of the unmasked payload",
    )
    payload_text: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
        comment="Sanitized UTF-8 text payload or hex dump representation",
    )
    payload_json: Mapped[dict[str, Any] | None] = mapped_column(
        JSON,
        nullable=True,
        comment="Parsed structured JSON if frame contains valid JSON",
    )
    delta_ms: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
        comment="Milliseconds elapsed since previous frame in the stream",
    )
    frame_timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        comment="Precise frame arrival timestamp",
    )

    # Relationships
    session: Mapped["SessionModel"] = relationship(
        "SessionModel",
        back_populates="frames",
    )

    __table_args__ = (
        Index("idx_frames_session_seq", "session_id", "sequence_num"),
        Index("idx_frames_opcode", "opcode"),
        Index("idx_frames_timestamp", "frame_timestamp"),
    )
