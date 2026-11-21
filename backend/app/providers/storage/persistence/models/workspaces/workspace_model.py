"""WorkspaceModel: Zero-auth anonymous tenant workspace with 18-hour sliding inactivity TTL."""
from datetime import datetime, timezone
from sqlalchemy import String, DateTime, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.providers.storage.persistence.base import Base, UUIDPrimaryKeyMixin, TimestampMixin


class WorkspaceModel(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """
    Isolated developer workspace. Automatically purged if inactive for > 18 hours.
    Multiple workspaces (e.g., 1, 2, 3) can belong to one anonymous browser owner_token.
    """
    __tablename__ = "workspaces"

    owner_token: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        index=True,
        comment="Anonymous browser owner token (cookie-backed, no login required)",
    )
    name: Mapped[str] = mapped_column(
        String(128),
        nullable=False,
        comment="Display name for this workspace (e.g., 'Session 1')",
    )
    last_active_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
        comment="Last API or proxy activity timestamp; used for 18-hour TTL purge",
    )

    __table_args__ = (
        Index("idx_workspaces_owner_last_active", "owner_token", "last_active_at"),
    )
