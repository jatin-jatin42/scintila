"""HTTP 101 Switching Protocols Handshake Interceptor with DoS Protections."""
import asyncio
import re
from urllib.parse import urlparse, parse_qs
from app.core.config import settings
from app.core.exceptions import ProtocolError
from app.core.logging import logger
from app.core.security import sanitize_headers


class HandshakeResult:
    def __init__(
        self,
        target_reader: asyncio.StreamReader,
        target_writer: asyncio.StreamWriter,
        subprotocol: str | None,
        path: str,
        workspace_id: str | None = None,
    ):
        self.target_reader = target_reader
        self.target_writer = target_writer
        self.subprotocol = subprotocol
        self.path = path
        self.workspace_id = workspace_id


class HandshakeInterceptor:
    @staticmethod
    async def intercept_and_upgrade(
        client_reader: asyncio.StreamReader,
        client_writer: asyncio.StreamWriter,
        target_ws_url: str,
    ) -> HandshakeResult:
        """
        Reads the client's HTTP upgrade request, enforces MAX_HANDSHAKE_SIZE, sanitizes headers
        (stripping permessage-deflate), negotiates connection with upstream target, and completes handshake.
        """
        # 1. Read client HTTP request until \r\n\r\n with MAX_HANDSHAKE_SIZE DoS guard
        client_request_raw = b""
        while b"\r\n\r\n" not in client_request_raw:
            chunk = await client_reader.read(1024)
            if not chunk:
                raise ProtocolError("Client disconnected before completing WebSocket handshake")
            client_request_raw += chunk

            if len(client_request_raw) > settings.MAX_HANDSHAKE_SIZE:
                # DoS Protection: Reject giant headers with HTTP 431
                client_writer.write(b"HTTP/1.1 431 Request Header Fields Too Large\r\n\r\n")
                await client_writer.drain()
                client_writer.close()
                raise ProtocolError(f"Handshake exceeded MAX_HANDSHAKE_SIZE ({settings.MAX_HANDSHAKE_SIZE} bytes)")

        request_lines = client_request_raw.decode("utf-8", errors="ignore").split("\r\n")
        first_line = request_lines[0]
        parts = first_line.split(" ", 2)
        if len(parts) < 3 or parts[0].upper() != "GET":
            raise ProtocolError(f"Invalid WebSocket handshake method: {first_line}")

        method, path, http_version = parts[0], parts[1], parts[2]

        # Extract optional workspace_id from /w/<uuid>/... path prefix or ?workspace_id= or cookie
        workspace_id: str | None = None
        clean_path = path
        ws_path_match = re.match(r"^/w/([0-9a-fA-F-]{36})(/.*)?$", path)
        if ws_path_match:
            workspace_id = ws_path_match.group(1)
            clean_path = ws_path_match.group(2) or "/"
        else:
            parsed_req = urlparse(path)
            qs = parse_qs(parsed_req.query)
            if "workspace_id" in qs and qs["workspace_id"]:
                workspace_id = qs["workspace_id"][0]

        # Parse upstream target host and port
        parsed_target = urlparse(target_ws_url)
        target_host = parsed_target.hostname or "127.0.0.1"
        target_port = parsed_target.port or (443 if parsed_target.scheme == "wss" else 80)
        target_path = parsed_target.path or clean_path

        # 2. Reconstruct sanitized headers for upstream
        upstream_headers: list[str] = [f"GET {target_path} HTTP/1.1"]
        client_subprotocol: str | None = None

        for line in request_lines[1:]:
            if not line:
                continue
            lower_line = line.lower()
            if lower_line.startswith("host:"):
                upstream_headers.append(f"Host: {target_host}:{target_port}")
            elif lower_line.startswith("cookie:") and not workspace_id:
                cookie_val = line.split(":", 1)[1]
                m = re.search(r"scintila_workspace_id=([0-9a-fA-F-]{36})", cookie_val)
                if m:
                    workspace_id = m.group(1)
                upstream_headers.append(line)
            elif lower_line.startswith("sec-websocket-extensions:"):
                # Strip permessage-deflate compression so payloads remain uncompressed UTF-8 JSON
                continue
            elif lower_line.startswith("sec-websocket-protocol:"):
                client_subprotocol = line.split(":", 1)[1].strip()
                upstream_headers.append(line)
            else:
                upstream_headers.append(line)

        upstream_handshake = "\r\n".join(upstream_headers) + "\r\n\r\n"

        # 3. Connect to upstream target
        target_reader, target_writer = await asyncio.open_connection(target_host, target_port)
        target_writer.write(upstream_handshake.encode("utf-8"))
        await target_writer.drain()

        # 4. Read upstream response with DoS limit
        upstream_response_raw = b""
        while b"\r\n\r\n" not in upstream_response_raw:
            chunk = await target_reader.read(1024)
            if not chunk:
                target_writer.close()
                raise ProtocolError("Target server closed connection during handshake")
            upstream_response_raw += chunk

            if len(upstream_response_raw) > settings.MAX_HANDSHAKE_SIZE:
                target_writer.close()
                raise ProtocolError("Upstream server response exceeded MAX_HANDSHAKE_SIZE")

        resp_lines = upstream_response_raw.decode("utf-8", errors="ignore").split("\r\n")
        status_line = resp_lines[0]
        if "101" not in status_line:
            target_writer.close()
            raise ProtocolError(f"Target server rejected WebSocket handshake: {status_line}")

        # 5. Sanitize target response (strip any compression headers from upstream)
        client_response_lines: list[str] = []
        negotiated_subprotocol: str | None = None

        for line in resp_lines:
            if not line:
                continue
            lower_line = line.lower()
            if lower_line.startswith("sec-websocket-extensions:"):
                continue
            if lower_line.startswith("sec-websocket-protocol:"):
                negotiated_subprotocol = line.split(":", 1)[1].strip()
            client_response_lines.append(line)

        client_response = "\r\n".join(client_response_lines) + "\r\n\r\n"

        # 6. Send 101 Switching Protocols to client
        client_writer.write(client_response.encode("utf-8"))
        await client_writer.drain()

        return HandshakeResult(
            target_reader=target_reader,
            target_writer=target_writer,
            subprotocol=negotiated_subprotocol or client_subprotocol,
            path=clean_path,
            workspace_id=workspace_id,
        )
