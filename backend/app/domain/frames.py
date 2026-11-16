"""Pure Domain entities for Scintila. Zero external dependencies."""
from dataclasses import dataclass
from enum import IntEnum, StrEnum
from datetime import datetime


class Opcode(IntEnum):
    CONTINUATION = 0x0
    TEXT = 0x1
    BINARY = 0x2
    CLOSE = 0x8
    PING = 0x9
    PONG = 0xA


class FrameDirection(StrEnum):
    CLIENT_TO_SERVER = "client_to_server"
    SERVER_TO_CLIENT = "server_to_client"


@dataclass(frozen=True)
class Frame:
    id: str
    session_id: str
    direction: FrameDirection
    opcode: Opcode
    fin: bool
    masked: bool
    payload_length: int
    payload: bytes
    timestamp: datetime
