"""SystemSettingModel: Persisted proxy and system configuration stored in PostgreSQL."""
from sqlalchemy import String, Text, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.providers.storage.persistence.base import Base, TimestampMixin


class SystemSettingModel(Base, TimestampMixin):
    """
    Stores system runtime configuration and proxy parameters in PostgreSQL.
    Changes made via the control plane are persisted here and applied to the runtime engine.
    """
    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(
        String(64),
        primary_key=True,
        comment="Unique configuration key identifier (e.g., 'target_ws_url')",
    )
    value: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        comment="Configuration value stored as string serialization",
    )
    value_type: Mapped[str] = mapped_column(
        String(16),
        default="string",
        nullable=False,
        comment="Data type for casting: string, int, bool, json",
    )
    category: Mapped[str] = mapped_column(
        String(32),
        default="proxy",
        nullable=False,
        comment="Logical grouping: proxy, security, spooler, network",
    )
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
        comment="Human-readable explanation of this configuration property",
    )

    __table_args__ = (
        Index("idx_system_settings_category", "category"),
    )
