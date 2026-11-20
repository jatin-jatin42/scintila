"""ChaosRuleModel: Persisted chaos engineering rules and condition matchers."""
from typing import Any
from sqlalchemy import String, Integer, Boolean, Text, JSON, ForeignKey, Enum as SQLEnum, Index
from sqlalchemy.orm import Mapped, mapped_column
from app.providers.storage.persistence.base import Base, UUIDPrimaryKeyMixin, TimestampMixin
from app.providers.storage.persistence.models.rules.enums import (
    ChaosActionType,
    RuleTargetDirection,
    MatcherType,
)


class ChaosRuleModel(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """
    Stores configurable rules that inject latency, corruption, or connection drops into active streams.
    """
    __tablename__ = "chaos_rules"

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
        comment="Human-readable rule name (e.g., 'Delay GraphQL Order Subscriptions')",
    )
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
        comment="Detailed explanation of the failure scenario being tested",
    )
    action: Mapped[ChaosActionType] = mapped_column(
        SQLEnum(ChaosActionType, name="chaos_action_type_enum", native_enum=False),
        nullable=False,
        comment="Action executed when this rule matches a frame",
    )
    direction: Mapped[RuleTargetDirection] = mapped_column(
        SQLEnum(RuleTargetDirection, name="rule_target_direction_enum", native_enum=False),
        default=RuleTargetDirection.SERVER_TO_CLIENT,
        nullable=False,
        comment="Traffic direction this rule applies to",
    )
    duration_ms: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
        comment="Latency injection duration in milliseconds for delay action",
    )
    target_opcode: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
        comment="Target specific opcode or NULL for all opcodes",
    )
    matcher_type: Mapped[MatcherType] = mapped_column(
        SQLEnum(MatcherType, name="matcher_type_enum", native_enum=False),
        default=MatcherType.ALL,
        nullable=False,
        comment="Condition matching strategy",
    )
    matcher_config: Mapped[dict[str, Any] | None] = mapped_column(
        JSON,
        nullable=True,
        comment="Matcher parameters (e.g. JSONPath query, expected value, regex pattern)",
    )
    enabled: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
        comment="Whether this chaos rule is actively evaluated",
    )

    __table_args__ = (
        Index("idx_rules_action", "action"),
        Index("idx_rules_enabled", "enabled"),
    )
