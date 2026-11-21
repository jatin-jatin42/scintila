"""ClientPresetModel: Persisted user-configurable WebSocket & GraphQL client payload presets."""
from sqlalchemy import String, Text, Boolean, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column
from app.providers.storage.persistence.base import Base, UUIDPrimaryKeyMixin, TimestampMixin


class ClientPresetModel(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """
    Stores user-configurable WebSocket/GraphQL payload presets for the Client Simulator.
    """
    __tablename__ = "client_presets"

    workspace_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("workspaces.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
        comment="Owning workspace ID for multi-tenant isolation",
    )

    name: Mapped[str] = mapped_column(
        String(128),
        nullable=False,
        comment="Human-readable preset name (e.g., 'GraphQL Connection Init')",
    )
    subprotocol: Mapped[str] = mapped_column(
        String(64),
        default="graphql-transport-ws",
        nullable=False,
        comment="WebSocket subprotocol (graphql-transport-ws, graphql-ws, none)",
    )
    payload: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        comment="JSON or raw text payload",
    )
    description: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
        comment="Optional description of the preset",
    )
    is_system: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False,
        comment="Whether this was a default seeded preset",
    )
