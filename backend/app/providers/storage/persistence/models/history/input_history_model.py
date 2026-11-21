"""UserInputHistoryModel: Stores recent user inputs (top latest 7) per workspace."""
from sqlalchemy import String, Text, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.providers.storage.persistence.base import Base, UUIDPrimaryKeyMixin, TimestampMixin


class UserInputHistoryModel(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """
    Tracks recent user inputs (e.g., Socket URLs, upstream URLs, payloads) for quick dropdown recall.
    """
    __tablename__ = "user_input_history"

    workspace_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
        comment="Owning workspace ID",
    )
    input_type: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        index=True,
        comment="Category of input (socket_url, target_ws_url, payload)",
    )
    value: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        comment="The stored input value",
    )

    __table_args__ = (
        Index("idx_input_history_ws_type_updated", "workspace_id", "input_type", "updated_at"),
    )
