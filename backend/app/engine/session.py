"""ProxySession: Manages full-duplex WebSocket forwarding with observability, chaos, backpressure & DB persistence."""
import asyncio
import json
import os
import uuid
from datetime import datetime, timezone
from app.core.config import settings
from app.core.exceptions import ProtocolError, MessageTooBigError
from app.core.logging import logger
from app.core.security import sanitize_payload_text
from app.domain.frames import Frame, FrameDirection, Opcode
from app.engine.framing.constants import CLOSE_MESSAGE_TOO_BIG, CLOSE_PROTOCOL_ERROR, CLOSE_NORMAL
from app.engine.framing.frame_reader import FrameReader
from app.engine.framing.frame_writer import FrameWriter
from app.engine.framing.models import ParsedFrame
from app.interfaces.sse.broadcaster import global_broadcaster
from app.modules.chaos.pipeline import ChaosPipeline
from app.providers.storage.memory.ring import global_ring_buffer
from app.providers.storage.persistence.database import get_session_factory
from app.providers.storage.persistence.models.frames.enums import FrameDirection as PersistFrameDirection
from app.providers.storage.persistence.models.sessions.enums import SessionStatus
from app.providers.storage.persistence.models.sessions.session_model import SessionModel
from app.providers.storage.persistence.spooler import global_frame_spooler


class ProxySession:
    def __init__(
        self,
        client_reader: asyncio.StreamReader,
        client_writer: asyncio.StreamWriter,
        target_reader: asyncio.StreamReader,
        target_writer: asyncio.StreamWriter,
        target_url: str = "ws://localhost:3000",
        client_ip: str = "127.0.0.1",
        client_port: int = 0,
        subprotocol: str | None = None,
        is_recorded: bool = False,
        workspace_id: str | None = None,
    ):
        self.session_id: str = str(uuid.uuid4())
        self.workspace_id: str | None = workspace_id
        self.client_reader = client_reader
        self.client_writer = client_writer
        self.target_reader = target_reader
        self.target_writer = target_writer
        self.target_url = target_url
        self.client_ip = client_ip
        self.client_port = client_port
        self.subprotocol = subprotocol
        self.is_recorded = is_recorded or settings.RECORD_ALL_SESSIONS
        self.spooler = global_frame_spooler

        self._frame_seq: int = 0
        self._last_frame_timestamp: datetime | None = None

        self.started_at: datetime = datetime.now(timezone.utc)
        self.ended_at: datetime | None = None
        self.frames_c2s: int = 0
        self.frames_s2c: int = 0
        self.bytes_transferred: int = 0
        self.is_active: bool = True
        self.is_zombie: bool = False
        self.close_code: int | None = None
        self.close_reason: str | None = None

        # Backpressure controls
        self._pending_delay_count: int = 0
        self._delay_drain_event = asyncio.Event()
        self._delay_drain_event.set()

        self._c2s_task: asyncio.Task | None = None
        self._s2c_task: asyncio.Task | None = None

    async def wait_for_delay_backpressure(self) -> None:
        """Pauses reading from the socket when pending delay queue exceeds watermark."""
        while self._pending_delay_count >= settings.MAX_DELAY_QUEUE_SIZE:
            self._delay_drain_event.clear()
            await self._delay_drain_event.wait()

    def increment_delayed_frame(self) -> None:
        self._pending_delay_count += 1

    def decrement_delayed_frame(self) -> None:
        self._pending_delay_count = max(0, self._pending_delay_count - 1)
        if self._pending_delay_count < (settings.MAX_DELAY_QUEUE_SIZE // 2):
            self._delay_drain_event.set()

    async def start(self) -> None:
        """Starts bidirectional forwarding between client and target."""
        if self.is_recorded:
            await self._init_db_session()

        global_broadcaster.broadcast(
            event_type="session_started",
            data={
                "session_id": self.session_id,
                "client_ip": self.client_ip,
                "client_port": self.client_port,
                "target_url": self.target_url,
                "subprotocol": self.subprotocol,
                "started_at": self.started_at.isoformat(),
            },
            workspace_id=self.workspace_id,
        )

        self._c2s_task = asyncio.create_task(self._forward_c2s(), name=f"c2s_{self.session_id}")
        self._s2c_task = asyncio.create_task(self._forward_s2c(), name=f"s2c_{self.session_id}")

        done, pending = await asyncio.wait(
            [self._c2s_task, self._s2c_task],
            return_when=asyncio.FIRST_COMPLETED,
        )

        for task in pending:
            task.cancel()

        self.close()

    def close(self) -> None:
        """Closes all streams, cancels tasks, and triggers database persistence."""
        if not self.is_active:
            return

        self.is_active = False
        self.ended_at = datetime.now(timezone.utc)
        self._delay_drain_event.set()  # Unblock any waiting backpressure

        if self._c2s_task and not self._c2s_task.done():
            self._c2s_task.cancel()
        if self._s2c_task and not self._s2c_task.done():
            self._s2c_task.cancel()

        self._close_all()
        asyncio.create_task(self._persist_to_db())

    async def _send_close_frame(self, writer: asyncio.StreamWriter, code: int, should_mask: bool) -> None:
        """Helper to send standard RFC 6455 Close Frame with error status code."""
        try:
            close_payload = code.to_bytes(2, "big")
            b0 = 0x88  # FIN=1, Opcode=0x8 (Close)
            b1 = 0x82 if should_mask else 0x02
            header = bytearray([b0, b1])

            if should_mask:
                mask_key = os.urandom(4)
                header.extend(mask_key)
                masked_payload = bytes(b ^ mask_key[i % 4] for i, b in enumerate(close_payload))
                writer.write(bytes(header) + masked_payload)
            else:
                writer.write(bytes(header) + close_payload)
            await writer.drain()
        except Exception:
            pass

    async def _init_db_session(self) -> None:
        """Initializes session record in DB to satisfy foreign key constraints for frame spooling."""
        try:
            session_record = SessionModel(
                id=self.session_id,
                workspace_id=self.workspace_id,
                client_ip=self.client_ip,
                client_port=self.client_port,
                target_url=self.target_url,
                subprotocol=self.subprotocol,
                status=SessionStatus.ACTIVE,
                started_at=self.started_at,
                is_recorded=self.is_recorded,
                frames_c2s=0,
                frames_s2c=0,
                bytes_transferred=0,
            )
            factory = get_session_factory()
            async with factory() as db_session:
                db_session.add(session_record)
                await db_session.commit()
        except Exception as e:
            logger.warning(f"[ProxySession] Failed to initialize DB session {self.session_id}: {e}")

    async def _persist_to_db(self) -> None:
        """Saves or updates completed session metadata to PostgreSQL and flushes frames."""
        try:
            if self.is_recorded:
                await self.spooler.flush()

            duration_ms = 0
            if self.ended_at and self.started_at:
                duration_ms = int((self.ended_at - self.started_at).total_seconds() * 1000)

            status = SessionStatus.CLOSED if self.close_code else SessionStatus.ABORTED
            if self.is_zombie:
                status = SessionStatus.ZOMBIE

            factory = get_session_factory()
            async with factory() as db_session:
                existing = await db_session.get(SessionModel, self.session_id)
                if existing:
                    existing.status = status
                    existing.ended_at = self.ended_at
                    existing.duration_ms = duration_ms
                    existing.frames_c2s = self.frames_c2s
                    existing.frames_s2c = self.frames_s2c
                    existing.bytes_transferred = self.bytes_transferred
                    existing.close_code = self.close_code
                    existing.close_reason = self.close_reason
                else:
                    session_record = SessionModel(
                        id=self.session_id,
                        workspace_id=self.workspace_id,
                        client_ip=self.client_ip,
                        client_port=self.client_port,
                        target_url=self.target_url,
                        subprotocol=self.subprotocol,
                        status=status,
                        started_at=self.started_at,
                        ended_at=self.ended_at,
                        duration_ms=duration_ms,
                        frames_c2s=self.frames_c2s,
                        frames_s2c=self.frames_s2c,
                        bytes_transferred=self.bytes_transferred,
                        close_code=self.close_code,
                        close_reason=self.close_reason,
                        is_recorded=self.is_recorded,
                    )
                    db_session.add(session_record)
                await db_session.commit()

            global_broadcaster.broadcast(
                event_type="session_closed",
                data={
                    "session_id": self.session_id,
                    "duration_ms": duration_ms,
                    "frames_c2s": self.frames_c2s,
                    "frames_s2c": self.frames_s2c,
                    "bytes_transferred": self.bytes_transferred,
                    "close_code": self.close_code,
                },
                workspace_id=self.workspace_id,
            )
            logger.debug(f"[ProxySession] Session {self.session_id} persisted to database.")
        except Exception as e:
            logger.warning(f"[ProxySession] Failed to persist session {self.session_id} to DB: {e}")

    async def _forward_c2s(self) -> None:
        """Forward frames from Client to Target with backpressure & error handling."""
        try:
            while self.is_active:
                try:
                    frame = await FrameReader.read_frame(
                        self.client_reader,
                        direction=FrameDirection.CLIENT_TO_SERVER,
                    )
                except MessageTooBigError as e:
                    self.close_code = CLOSE_MESSAGE_TOO_BIG
                    self.close_reason = str(e)
                    await self._send_close_frame(self.client_writer, CLOSE_MESSAGE_TOO_BIG, should_mask=False)
                    break
                except ProtocolError as e:
                    self.close_code = CLOSE_PROTOCOL_ERROR
                    self.close_reason = str(e)
                    await self._send_close_frame(self.client_writer, CLOSE_PROTOCOL_ERROR, should_mask=False)
                    break

                self.frames_c2s += 1
                self.bytes_transferred += frame.payload_length

                # Tap raw frame to in-memory telemetry ring buffer & SSE
                self._tap_frame(frame)

                # Close frame handling
                if frame.opcode == Opcode.CLOSE:
                    self.close_code = CLOSE_NORMAL
                    await FrameWriter.write_frame(self.target_writer, frame, should_mask=True)
                    break

                # Process through Chaos Pipeline (with backpressure support)
                frames_to_send = await ChaosPipeline.process_frame(frame, self)

                if self.is_zombie or frames_to_send is None:
                    continue

                for f in frames_to_send:
                    await FrameWriter.write_frame(self.target_writer, f, should_mask=True)
        except (asyncio.IncompleteReadError, ConnectionResetError, BrokenPipeError, asyncio.CancelledError):
            pass

    async def _forward_s2c(self) -> None:
        """Forward frames from Target to Client with backpressure & error handling."""
        try:
            while self.is_active:
                try:
                    frame = await FrameReader.read_frame(
                        self.target_reader,
                        direction=FrameDirection.SERVER_TO_CLIENT,
                    )
                except MessageTooBigError as e:
                    self.close_code = CLOSE_MESSAGE_TOO_BIG
                    self.close_reason = str(e)
                    await self._send_close_frame(self.client_writer, CLOSE_MESSAGE_TOO_BIG, should_mask=False)
                    break
                except ProtocolError as e:
                    self.close_code = CLOSE_PROTOCOL_ERROR
                    self.close_reason = str(e)
                    await self._send_close_frame(self.client_writer, CLOSE_PROTOCOL_ERROR, should_mask=False)
                    break

                self.frames_s2c += 1
                self.bytes_transferred += frame.payload_length

                # Tap raw frame to in-memory telemetry ring buffer & SSE
                self._tap_frame(frame)

                # Close frame handling
                if frame.opcode == Opcode.CLOSE:
                    self.close_code = CLOSE_NORMAL
                    await FrameWriter.write_frame(self.client_writer, frame, should_mask=False)
                    break

                # Process through Chaos Pipeline (with backpressure support)
                frames_to_send = await ChaosPipeline.process_frame(frame, self)

                if self.is_zombie or frames_to_send is None:
                    continue

                for f in frames_to_send:
                    await FrameWriter.write_frame(self.client_writer, f, should_mask=False)
        except (asyncio.IncompleteReadError, ConnectionResetError, BrokenPipeError, asyncio.CancelledError):
            pass

    def _tap_frame(self, frame: ParsedFrame) -> None:
        now = datetime.now(timezone.utc)
        domain_frame = Frame(
            id=str(uuid.uuid4()),
            session_id=self.session_id,
            direction=frame.direction,
            opcode=frame.opcode,
            fin=frame.fin,
            masked=frame.masked,
            payload_length=frame.payload_length,
            payload=frame.payload,
            timestamp=now,
        )
        global_ring_buffer.append(domain_frame)

        sanitized_text = sanitize_payload_text(
            frame.payload,
            max_chars=2000,
            redact=settings.REDACT_SENSITIVE_DATA,
        )

        global_broadcaster.broadcast(
            event_type="frame",
            data={
                "id": domain_frame.id,
                "session_id": self.session_id,
                "direction": str(frame.direction),
                "opcode": int(frame.opcode),
                "fin": frame.fin,
                "masked": frame.masked,
                "payload_length": frame.payload_length,
                "payload_text": sanitized_text,
                "timestamp": now.isoformat(),
            },
            workspace_id=self.workspace_id,
        )

        if self.is_recorded:
            self._frame_seq += 1
            delta_ms = 0
            if self._last_frame_timestamp:
                delta_ms = max(0, int((now - self._last_frame_timestamp).total_seconds() * 1000))
            self._last_frame_timestamp = now

            payload_json = None
            if sanitized_text and (sanitized_text.startswith("{") or sanitized_text.startswith("[")):
                try:
                    payload_json = json.loads(sanitized_text)
                except Exception:
                    payload_json = None

            self.spooler.enqueue({
                "id": domain_frame.id,
                "session_id": self.session_id,
                "sequence_num": self._frame_seq,
                "direction": PersistFrameDirection(frame.direction.value),
                "opcode": int(frame.opcode),
                "fin": frame.fin,
                "masked": frame.masked,
                "payload_length": frame.payload_length,
                "payload_text": sanitized_text,
                "payload_json": payload_json,
                "delta_ms": delta_ms,
                "frame_timestamp": now,
            })

    def _close_all(self) -> None:
        for w in (self.client_writer, self.target_writer):
            try:
                w.close()
            except Exception:
                pass
