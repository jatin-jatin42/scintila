"""ReplayJobModel: Tracks playback of recorded frame sequences against target servers."""
from datetime import datetime
from sqlalchemy import String, Integer, Float, ForeignKey, DateTime, Enum as SQLEnum, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.providers.storage.persistence.base import Base, UUIDPrimaryKeyMixin, TimestampMixin
from app.providers.storage.persistence.models.replay.enums import ReplayJobStatus


class ReplayJobModel(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """
    Manages state and metrics for re-firing recorded WebSocket sessions into a target.
    """
    __tablename__ = "replay_jobs"

    source_session_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("sessions.id", ondelete="CASCADE"),
        nullable=False,
        comment="ID of the recorded source session being replayed",
    )
    target_url: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="Target WebSocket URI receiving the replayed stream",
    )
    speed_factor: Mapped[float] = mapped_column(
        Float,
        default=1.0,
        nullable=False,
        comment="Playback speed multiplier (e.g. 1.0=realtime, 2.0=2x speed, 0.5=half speed)",
    )
    status: Mapped[ReplayJobStatus] = mapped_column(
        SQLEnum(ReplayJobStatus, name="replay_job_status_enum", native_enum=False),
        default=ReplayJobStatus.PENDING,
        nullable=False,
        comment="Current execution state of the replay job",
    )
    total_frames: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        comment="Total count of frames queued for replay",
    )
    sent_frames: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
        comment="Count of frames successfully transmitted so far",
    )
    started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        comment="Timestamp when replay transmission commenced",
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        comment="Timestamp when replay finished or aborted",
    )

    __table_args__ = (
        Index("idx_replay_source_session", "source_session_id"),
        Index("idx_replay_status", "status"),
    )
