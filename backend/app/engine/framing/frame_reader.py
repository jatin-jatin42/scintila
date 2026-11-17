"""RFC 6455 Frame Reader with High-Performance Masking and DoS Safeguards."""
import asyncio
from app.core.config import settings
from app.core.exceptions import ProtocolError, MessageTooBigError
from app.domain.frames import Opcode, FrameDirection
from app.engine.framing.constants import CONTROL_OPCODES
from app.engine.framing.masking import apply_mask
from app.engine.framing.models import ParsedFrame


class FrameReader:
    @staticmethod
    async def read_frame(
        reader: asyncio.StreamReader,
        direction: FrameDirection,
    ) -> ParsedFrame:
        """
        Reads exactly one RFC 6455 frame from the stream reader.
        Enforces:
        - RSV bits strictly 0 (RFC 6455 Section 5.2).
        - Control frames payload <= 125 bytes and non-fragmented (Section 5.5).
        - Maximum frame size limit (MAX_FRAME_SIZE) to prevent DoS memory exhaustion.
        - Fast C-level XOR unmasking.
        """
        # 1. Read mandatory 2-byte header
        header = await reader.readexactly(2)
        b0, b1 = header[0], header[1]

        fin = bool(b0 & 0x80)
        rsv = b0 & 0x70
        raw_opcode = b0 & 0x0F

        if rsv != 0:
            raise ProtocolError(f"Protocol violation: non-zero RSV bits: {rsv:#x}")

        try:
            opcode = Opcode(raw_opcode)
        except ValueError:
            raise ProtocolError(f"Protocol violation: invalid RFC 6455 opcode: {raw_opcode:#x}")

        masked = bool(b1 & 0x80)
        length = b1 & 0x7F

        # 2. Handle Extended Payload Lengths
        if length == 126:
            ext_len_bytes = await reader.readexactly(2)
            length = int.from_bytes(ext_len_bytes, "big")
        elif length == 127:
            ext_len_bytes = await reader.readexactly(8)
            length = int.from_bytes(ext_len_bytes, "big")

        if opcode in CONTROL_OPCODES:
            if length > 125:
                raise ProtocolError(f"Control frame {opcode.name} payload length {length} exceeds 125 bytes limit")
            if not fin:
                raise ProtocolError(f"Control frame {opcode.name} must not be fragmented (FIN must be 1)")

        if length > settings.MAX_FRAME_SIZE:
            raise MessageTooBigError(f"Payload size {length} bytes exceeds MAX_FRAME_SIZE ({settings.MAX_FRAME_SIZE} bytes)")

        # 3. Read Masking Key if present
        masking_key = await reader.readexactly(4) if masked else None

        # 4. Read Payload
        raw_payload = await reader.readexactly(length) if length > 0 else b""

        # 5. Fast Unmask
        if masked and masking_key:
            payload = apply_mask(raw_payload, masking_key)
        else:
            payload = raw_payload

        return ParsedFrame(
            direction=direction,
            opcode=opcode,
            fin=fin,
            masked=masked,
            payload_length=length,
            payload=payload,
            masking_key=masking_key,
        )
