"""SSE Broadcaster: Pub/Sub engine for real-time workspace-scoped frame telemetry."""
import asyncio
from typing import Any
from app.core.logging import logger


class SSEBroadcaster:
    def __init__(self):
        self._subscribers: dict[asyncio.Queue[dict[str, Any]], str | None] = {}
        self._lock = asyncio.Lock()

    async def subscribe(self, workspace_id: str | None = None) -> asyncio.Queue[dict[str, Any]]:
        """Registers a new client queue to receive live telemetry events for a workspace."""
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=1000)
        async with self._lock:
            self._subscribers[queue] = workspace_id
        logger.debug(f"[SSEBroadcaster] New subscriber connected (ws={workspace_id}). Total: {len(self._subscribers)}")
        return queue

    async def unsubscribe(self, queue: asyncio.Queue[dict[str, Any]]) -> None:
        """Removes a client queue on disconnect."""
        async with self._lock:
            self._subscribers.pop(queue, None)
        logger.debug(f"[SSEBroadcaster] Subscriber removed. Total: {len(self._subscribers)}")

    def broadcast(
        self, event_type: str, data: dict[str, Any], workspace_id: str | None = None
    ) -> None:
        """
        Dispatches an event non-blocking to matching workspace subscriber queues.
        Drops oldest if queue is full to prevent backpressure blocking the proxy pipe.
        """
        event = {"type": event_type, "data": data}
        for q, sub_ws in list(self._subscribers.items()):
            # Filter strictly if both subscriber and event specify a workspace_id
            if sub_ws is not None and workspace_id is not None and sub_ws != workspace_id:
                continue
            try:
                q.put_nowait(event)
            except asyncio.QueueFull:
                try:
                    q.get_nowait()  # Discard stale item
                    q.put_nowait(event)
                except Exception:
                    pass

    @property
    def subscriber_count(self) -> int:
        return len(self._subscribers)


global_broadcaster = SSEBroadcaster()
