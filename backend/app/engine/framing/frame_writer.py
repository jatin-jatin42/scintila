"""RFC 6455 Frame Writer with High-Performance In-Place Masking."""
import asyncio
import os
from app.engine.framing.masking import apply_mask
from app.engine.framing.models import ParsedFrame


class FrameWriter:
    @staticmethod
    async def write_frame(
        writer: asyncio.StreamWriter,
        frame: ParsedFrame,
        should_mask: bool,
    ) -> None:
        """
        Serializes and writes an RFC 6455 frame.
        - If should_mask is True (client-to-server): generates random 4-byte key and applies fast XOR mask.
        - If should_mask is False (server-to-client): writes unmasked payload.
        """
        payload = frame.payload
        p_len = len(payload)

        b0 = (0x80 if frame.fin else 0x00) | (int(frame.opcode) & 0x0F)
        b1 = 0x80 if should_mask else 0x00

        header = bytearray([b0])

        if p_len <= 125:
            header.append(b1 | p_len)
        elif p_len <= 65535:
            header.append(b1 | 126)
            header.extend(p_len.to_bytes(2, "big"))
        else:
            header.append(b1 | 127)
            header.extend(p_len.to_bytes(8, "big"))

        if should_mask:
            mask_key = os.urandom(4)
            header.extend(mask_key)
            masked_payload = apply_mask(payload, mask_key)
            data_to_send = bytes(header) + masked_payload
        else:
            data_to_send = bytes(header) + payload

        writer.write(data_to_send)
        await writer.drain()
