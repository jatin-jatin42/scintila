"""High-speed In-Memory Circular Ring Buffer for live frame telemetry."""
from collections import deque
from threading import Lock
from app.domain.frames import Frame


class InMemoryRingBuffer:
    def __init__(self, capacity: int = 10000):
        self._capacity = capacity
        self._buffer: deque[Frame] = deque(maxlen=capacity)
        self._lock = Lock()

    def append(self, frame: Frame) -> None:
        with self._lock:
            self._buffer.append(frame)

    def get_recent(self, limit: int = 100) -> list[Frame]:
        with self._lock:
            items = list(self._buffer)
            return items[-limit:]

    def clear(self) -> None:
        with self._lock:
            self._buffer.clear()

    @property
    def size(self) -> int:
        with self._lock:
            return len(self._buffer)


# Default global ring buffer instance
global_ring_buffer = InMemoryRingBuffer(capacity=10000)
