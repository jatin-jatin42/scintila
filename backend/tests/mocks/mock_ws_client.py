"""Mock WebSocket Client for testing raw RFC 6455 frame exchanges."""
import asyncio
import base64
import os

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


class MockWSClient:
    def __init__(self, host: str, port: int, path: str = "/"):
        self.host = host
        self.port = port
        self.path = path
        self.reader: asyncio.StreamReader | None = None
        self.writer: asyncio.StreamWriter | None = None

    async def connect(self) -> None:
        self.reader, self.writer = await asyncio.open_connection(self.host, self.port)
        key = base64.b64encode(os.urandom(16)).decode()
        handshake = (
            f"GET {self.path} HTTP/1.1\r\n"
            f"Host: {self.host}:{self.port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n"
            f"Sec-WebSocket-Extensions: permessage-deflate\r\n\r\n"
        )
        self.writer.write(handshake.encode("utf-8"))
        await self.writer.drain()

        # Read response headers until \r\n\r\n
        response = b""
        while b"\r\n\r\n" not in response:
            chunk = await self.reader.read(1024)
            if not chunk:
                raise ConnectionError("Server disconnected during handshake")
            response += chunk

        first_line = response.split(b"\r\n")[0].decode()
        if "101" not in first_line:
            raise ConnectionError(f"Handshake rejected: {first_line}")

    async def send_text(self, text: str, fin: bool = True, opcode: int = 1) -> None:
        payload = text.encode("utf-8")
        mask_key = os.urandom(4)
        masked_payload = bytes(b ^ mask_key[i % 4] for i, b in enumerate(payload))

        b0 = (0x80 if fin else 0x00) | (opcode & 0x0F)
        p_len = len(payload)

        header = bytearray([b0])
        if p_len <= 125:
            header.append(0x80 | p_len)
        elif p_len <= 65535:
            header.append(0x80 | 126)
            header.extend(p_len.to_bytes(2, "big"))
        else:
            header.append(0x80 | 127)
            header.extend(p_len.to_bytes(8, "big"))

        header.extend(mask_key)
        self.writer.write(bytes(header) + masked_payload)
        await self.writer.drain()

    async def receive_frame(self) -> dict:
        header = await self.reader.readexactly(2)
        b0, b1 = header[0], header[1]
        fin = bool(b0 & 0x80)
        opcode = b0 & 0x0F
        masked = bool(b1 & 0x80)
        length = b1 & 0x7F

        if length == 126:
            ext = await self.reader.readexactly(2)
            length = int.from_bytes(ext, "big")
        elif length == 127:
            ext = await self.reader.readexactly(8)
            length = int.from_bytes(ext, "big")

        mask_key = await self.reader.readexactly(4) if masked else None
        raw_payload = await self.reader.readexactly(length) if length > 0 else b""

        if masked and mask_key:
            payload = bytes(b ^ mask_key[i % 4] for i, b in enumerate(raw_payload))
        else:
            payload = raw_payload

        return {
            "fin": fin,
            "opcode": opcode,
            "masked": masked,
            "payload_length": length,
            "payload_bytes": payload,
            "payload_text": payload.decode("utf-8", errors="ignore"),
        }

    async def close(self) -> None:
        if self.writer:
            # Send close frame
            mask_key = os.urandom(4)
            self.writer.write(bytes([0x88, 0x80]) + mask_key)
            await self.writer.drain()
            self.writer.close()
            await self.writer.wait_closed()
