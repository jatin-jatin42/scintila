"""Framing models for RFC 6455 Parsed Frames."""
from dataclasses import dataclass
from app.domain.frames import Opcode, FrameDirection


@dataclass
class ParsedFrame:
    direction: FrameDirection
    opcode: Opcode
    fin: bool
    masked: bool
    payload_length: int
    payload: bytes
    masking_key: bytes | None = None

    @property
    def payload_text(self) -> str:
        return self.payload.decode("utf-8", errors="replace")
