"""Domain models for active WebSocket proxy sessions."""
from dataclasses import dataclass
from datetime import datetime


@dataclass
class Session:
    session_id: str
    client_address: str
    target_address: str
    started_at: datetime
    frames_client_to_server: int = 0
    frames_server_to_client: int = 0
    bytes_transferred: int = 0
    is_active: bool = True
