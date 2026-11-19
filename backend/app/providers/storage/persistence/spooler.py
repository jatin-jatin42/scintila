"""FrameSpooler: Asynchronous high-throughput batch persister for WebSocket frame records."""
import asyncio
from datetime import datetime, timezone
from typing import Any
from app.core.config import settings
from app.core.logging import logger
from app.providers.storage.persistence.database import get_session_factory
from app.providers.storage.persistence.models.frames.frame_record_model import FrameRecordModel


class FrameSpooler:
    """
    Buffers WebSocket frame records in an in-memory queue and commits them in batches
    to PostgreSQL/SQLite using SQLAlchemy 2.0 bulk persistence.
    """

    def __init__(
        self,
        batch_size: int | None = None,
        flush_interval_ms: int | None = None,
        max_queue_size: int | None = None,
    ):
        self.batch_size = batch_size if batch_size is not None else settings.SPOOLER_BATCH_SIZE
        self.flush_interval = (
            flush_interval_ms if flush_interval_ms is not None else settings.SPOOLER_FLUSH_INTERVAL_MS
        ) / 1000.0
        self.max_queue_size = (
            max_queue_size if max_queue_size is not None else settings.SPOOLER_MAX_QUEUE_SIZE
        )

        self._queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=self.max_queue_size)
        self._worker_task: asyncio.Task | None = None
        self._is_running: bool = False
        self._flush_lock = asyncio.Lock()

        # Telemetry metrics
        self.total_enqueued: int = 0
        self.total_persisted: int = 0
        self.total_dropped: int = 0
        self.total_flushes: int = 0

    def start(self) -> None:
        """Starts the background worker loop if not already running."""
        if self._is_running:
            return
        self._is_running = True
        try:
            loop = asyncio.get_running_loop()
            self._worker_task = loop.create_task(self._worker_loop(), name="frame_spooler_worker")
            logger.debug("[FrameSpooler] Background batch persistence worker started.")
        except RuntimeError:
            # Event loop not running yet; will start on first enqueue
            self._is_running = False

    def enqueue(self, frame_dict: dict[str, Any]) -> bool:
        """
        Enqueues a frame record dictionary for batch persistence.
        Non-blocking to ensure zero impact on WebSocket proxy latency.
        """
        if not self._is_running or self._worker_task is None or self._worker_task.done():
            self.start()

        try:
            self._queue.put_nowait(frame_dict)
            self.total_enqueued += 1
            return True
        except asyncio.QueueFull:
            self.total_dropped += 1
            logger.warning("[FrameSpooler] Queue capacity reached; frame dropped to protect proxy throughput.")
            return False

    async def _worker_loop(self) -> None:
        """Background loop flushing batches either on size watermark or timeout."""
        while self._is_running:
            batch: list[dict[str, Any]] = []
            try:
                # Wait for the first item with timeout corresponding to flush_interval
                item = await asyncio.wait_for(self._queue.get(), timeout=self.flush_interval)
                batch.append(item)
                self._queue.task_done()

                # Drain additional available items up to batch_size
                while len(batch) < self.batch_size and not self._queue.empty():
                    batch.append(self._queue.get_nowait())
                    self._queue.task_done()

            except asyncio.TimeoutError:
                # Timeout elapsed; check if any items arrived
                pass
            except asyncio.CancelledError:
                break

            if batch:
                await self._persist_batch(batch)

    async def _persist_batch(self, batch: list[dict[str, Any]]) -> None:
        """Commits a batch of frame records to the database."""
        if not batch:
            return

        async with self._flush_lock:
            await self._persist_batch_direct(batch)

    async def _persist_batch_direct(self, batch: list[dict[str, Any]]) -> None:
        """Internal worker to execute bulk insert."""
        try:
            models = [FrameRecordModel(**row) for row in batch]
            factory = get_session_factory()
            async with factory() as db_session:
                db_session.add_all(models)
                await db_session.commit()

            self.total_persisted += len(batch)
            self.total_flushes += 1
            logger.debug(f"[FrameSpooler] Persisted batch of {len(batch)} frames. Total: {self.total_persisted}")
        except Exception as e:
            logger.warning(f"[FrameSpooler] Failed to persist batch of {len(batch)} frames: {e}")

    async def flush(self) -> None:
        """Immediately drains all queued frames and commits them to the database."""
        async with self._flush_lock:
            batch: list[dict[str, Any]] = []
            while not self._queue.empty():
                try:
                    item = self._queue.get_nowait()
                    batch.append(item)
                    self._queue.task_done()
                    if len(batch) >= self.batch_size:
                        await self._persist_batch_direct(batch)
                        batch = []
                except asyncio.QueueEmpty:
                    break

            if batch:
                await self._persist_batch_direct(batch)

    async def stop(self) -> None:
        """Drains remaining queue and terminates the worker task."""
        self._is_running = False
        if self._worker_task:
            self._worker_task.cancel()
            try:
                await self._worker_task
            except asyncio.CancelledError:
                pass
            self._worker_task = None

        await self.flush()
        logger.debug("[FrameSpooler] Spooler stopped and drained.")


global_frame_spooler = FrameSpooler()
