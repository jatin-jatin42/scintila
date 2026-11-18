"""ProxyServer: Asyncio TCP listener on port 8080."""
import asyncio
from app.core.logging import logger
from app.engine.handshake.interceptor import HandshakeInterceptor
from app.engine.session import ProxySession
from app.providers.storage.persistence.spooler import global_frame_spooler


class ProxyServer:
    def __init__(
        self,
        host: str = "0.0.0.0",
        port: int = 8080,
        target_ws_url: str = "ws://localhost:3000",
        record_sessions: bool = False,
    ):
        self.host = host
        self.port = port
        self.target_ws_url = target_ws_url
        self.record_sessions = record_sessions
        self.server: asyncio.Server | None = None
        self._active_sessions: dict[str, ProxySession] = {}

    async def start(self) -> None:
        self.server = await asyncio.start_server(self._handle_client, self.host, self.port)
        self.port = self.server.sockets[0].getsockname()[1]
        logger.info(f"[ProxyServer] Listening on {self.host}:{self.port} -> Upstream: {self.target_ws_url}")

    async def stop(self) -> None:
        if self.server:
            self.server.close()
            for session in list(self._active_sessions.values()):
                session.close()
            await self.server.wait_closed()
            await global_frame_spooler.flush()
            logger.info("[ProxyServer] Server closed.")

    async def _handle_client(self, client_reader: asyncio.StreamReader, client_writer: asyncio.StreamWriter) -> None:
        client_addr = client_writer.get_extra_info("peername") or ("127.0.0.1", 0)
        client_ip, client_port = client_addr[0], client_addr[1]

        try:
            handshake = await HandshakeInterceptor.intercept_and_upgrade(
                client_reader=client_reader,
                client_writer=client_writer,
                target_ws_url=self.target_ws_url,
            )

            session = ProxySession(
                client_reader=client_reader,
                client_writer=client_writer,
                target_reader=handshake.target_reader,
                target_writer=handshake.target_writer,
                target_url=self.target_ws_url,
                client_ip=client_ip,
                client_port=client_port,
                subprotocol=handshake.subprotocol,
                is_recorded=self.record_sessions,
                workspace_id=handshake.workspace_id,
            )
            self._active_sessions[session.session_id] = session

            try:
                await session.start()
            finally:
                self._active_sessions.pop(session.session_id, None)
        except Exception as e:
            logger.debug(f"[ProxyServer] Handshake or session error for {client_addr}: {e}")
            client_writer.close()
