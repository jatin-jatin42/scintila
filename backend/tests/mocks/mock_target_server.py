"""Mock WebSocket Target Server for automated tests and local verification."""
import asyncio
import base64
import hashlib
import json
import os
from typing import Callable

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


class MockTargetServer:
    def __init__(self, host: str = "127.0.0.1", port: int = 0):
        self.host = host
        self.port = port
        self.server: asyncio.Server | None = None
        self.received_frames: list[dict] = []
        self._custom_handler: Callable[[str], str | None] | None = None

    async def start(self) -> int:
        self.server = await asyncio.start_server(self._handle_client, self.host, self.port)
        self.port = self.server.sockets[0].getsockname()[1]
        return self.port

    async def stop(self) -> None:
        if self.server:
            self.server.close()
            await self.server.wait_closed()

    def set_custom_handler(self, handler: Callable[[str], str | None]) -> None:
        self._custom_handler = handler

    async def _handle_client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        # 1. Complete HTTP 101 Handshake
        request_data = b""
        while b"\r\n\r\n" not in request_data:
            chunk = await reader.read(1024)
            if not chunk:
                writer.close()
                return
            request_data += chunk

        lines = request_data.decode("utf-8", errors="ignore").split("\r\n")
        sec_key = None
        for line in lines:
            if line.lower().startswith("sec-websocket-key:"):
                sec_key = line.split(":", 1)[1].strip()
                break

        if not sec_key:
            writer.write(b"HTTP/1.1 400 Bad Request\r\n\r\n")
            await writer.drain()
            writer.close()
            return

        accept_val = base64.b64encode(hashlib.sha1((sec_key + WS_GUID).encode()).digest()).decode()
        response = (
            f"HTTP/1.1 101 Switching Protocols\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {accept_val}\r\n\r\n"
        )
        writer.write(response.encode("utf-8"))
        await writer.drain()

        # 2. Frame processing loop
        try:
            while True:
                header = await reader.readexactly(2)
                b0, b1 = header[0], header[1]
                fin = bool(b0 & 0x80)
                opcode = b0 & 0x0F
                masked = bool(b1 & 0x80)
                length = b1 & 0x7F

                if length == 126:
                    ext = await reader.readexactly(2)
                    length = int.from_bytes(ext, "big")
                elif length == 127:
                    ext = await reader.readexactly(8)
                    length = int.from_bytes(ext, "big")

                mask_key = await reader.readexactly(4) if masked else None
                raw_payload = await reader.readexactly(length) if length > 0 else b""

                if masked and mask_key:
                    unmasked = bytes(b ^ mask_key[i % 4] for i, b in enumerate(raw_payload))
                else:
                    unmasked = raw_payload

                text_content = unmasked.decode("utf-8", errors="ignore")
                self.received_frames.append({
                    "opcode": opcode,
                    "fin": fin,
                    "payload_length": length,
                    "text": text_content,
                })

                if opcode == 0x8:  # Close
                    # Echo close frame back and exit
                    writer.write(bytes([0x88, 0x00]))
                    await writer.drain()
                    break
                elif opcode == 0x9:  # Ping
                    # Echo pong frame
                    writer.write(bytes([0x8A, 0x00]))
                    await writer.drain()
                elif opcode in (0x1, 0x0):  # Text or Continuation
                    # GraphQL subprotocol check
                    reply_payload: bytes | None = None
                    if self._custom_handler:
                        res = self._custom_handler(text_content)
                        if res is not None:
                            reply_payload = res.encode("utf-8")
                    elif "connection_init" in text_content:
                        reply_payload = json.dumps({"type": "connection_ack"}).encode("utf-8")
                    elif "subscribe" in text_content:
                        reply_payload = json.dumps({
                            "type": "next",
                            "payload": {"data": {"orderStatus": "DISPATCHED"}}
                        }).encode("utf-8")
                    else:
                        # Standard echo
                        reply_payload = unmasked

                    if reply_payload is not None:
                        # Server to client frames MUST NOT be masked
                        frame_header = bytearray([0x81 if opcode == 0x1 else 0x80])
                        p_len = len(reply_payload)
                        if p_len <= 125:
                            frame_header.append(p_len)
                        elif p_len <= 65535:
                            frame_header.append(126)
                            frame_header.extend(p_len.to_bytes(2, "big"))
                        else:
                            frame_header.append(127)
                            frame_header.extend(p_len.to_bytes(8, "big"))

                        writer.write(bytes(frame_header) + reply_payload)
                        await writer.drain()
        except (asyncio.IncompleteReadError, ConnectionResetError):
            pass
        finally:
            writer.close()


if __name__ == "__main__":
    import sys

    target_port = int(sys.argv[1]) if len(sys.argv) > 1 else 9001

    async def main():
        server = MockTargetServer(host="0.0.0.0", port=target_port)
        bound_port = await server.start()
        print(f"Mock WebSocket Target Server listening on ws://localhost:{bound_port}")
        print("  - Supports RFC 6455 Text/Binary echo")
        print("  - Supports GraphQL subscription handshake ('connection_init' -> 'connection_ack')")
        print("Press Ctrl+C to stop.")
        try:
            await asyncio.Event().wait()
        except (KeyboardInterrupt, asyncio.CancelledError):
            await server.stop()
            print("\nServer stopped cleanly.")

    asyncio.run(main())
