"""Scintila Domain Exceptions."""


class ScintilaError(Exception):
    """Base exception for all Scintila errors."""
    pass


class ProtocolError(ScintilaError):
    """Raised when an RFC 6455 protocol violation occurs (causes close code 1002)."""
    pass


class MessageTooBigError(ProtocolError):
    """Raised when frame exceeds MAX_FRAME_SIZE (causes close code 1009)."""
    pass


class MaskingError(ProtocolError):
    """Raised when client frame masking requirements are violated."""
    pass


class RuleNotFoundError(ScintilaError):
    """Raised when an identified chaos rule does not exist."""
    pass
