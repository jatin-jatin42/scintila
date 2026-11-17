"""Low-level RFC 6455 Frame Decoder."""
from app.core.exceptions import ProtocolError
from app.domain.frames import Opcode


class FrameHeader:
    def __init__(
        self,
        fin: bool,
        opcode: Opcode,
        masked: bool,
        payload_length: int,
        masking_key: bytes | None,
        header_size: int,
    ):
        self.fin = fin
        self.opcode = opcode
        self.masked = masked
        self.payload_length = payload_length
        self.masking_key = masking_key
        self.header_size = header_size


def parse_frame_header(data: bytes) -> FrameHeader | None:
    """
    Parses an RFC 6455 frame header from raw incoming bytes.
    Returns None if more bytes are needed to complete the header.
    """
    if len(data) < 2:
        return None

    byte0 = data[0]
    byte1 = data[1]

    fin = bool(byte0 & 0x80)
    raw_opcode = byte0 & 0x0F

    try:
        opcode = Opcode(raw_opcode)
    except ValueError:
        raise ProtocolError(f"Invalid RFC 6455 opcode: {raw_opcode}")

    masked = bool(byte1 & 0x80)
    length = byte1 & 0x7F
    offset = 2

    if length == 126:
        if len(data) < offset + 2:
            return None
        length = int.from_bytes(data[offset:offset + 2], "big")
        offset += 2
    elif length == 127:
        if len(data) < offset + 8:
            return None
        length = int.from_bytes(data[offset:offset + 8], "big")
        offset += 8

    masking_key: bytes | None = None
    if masked:
        if len(data) < offset + 4:
            return None
        masking_key = data[offset:offset + 4]
        offset += 4

    return FrameHeader(
        fin=fin,
        opcode=opcode,
        masked=masked,
        payload_length=length,
        masking_key=masking_key,
        header_size=offset,
    )
