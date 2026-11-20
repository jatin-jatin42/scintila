"""Agent Skill/Tool: Inspect recent frame history."""
from app.providers.storage.memory.ring import global_ring_buffer


def get_frame_history_tool(limit: int = 50) -> list[dict]:
    """Retrieves recent frames from the in-memory telemetry buffer."""
    frames = global_ring_buffer.get_recent(limit=limit)
    return [
        {
            "id": f.id,
            "session_id": f.session_id,
            "direction": str(f.direction),
            "opcode": int(f.opcode),
            "payload_length": f.payload_length,
            "timestamp": f.timestamp.isoformat(),
        }
        for f in frames
    ]
