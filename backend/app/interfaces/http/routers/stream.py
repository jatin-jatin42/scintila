"""HTTP Router: Server-Sent Events (SSE) Live Telemetry Stream."""
import asyncio
import json
from fastapi import APIRouter, Request, Query
from fastapi.responses import StreamingResponse
from app.interfaces.sse.broadcaster import global_broadcaster

router = APIRouter(prefix="/stream", tags=["Telemetry Stream"])


@router.get("/events")
async def stream_events(
    request: Request,
    max_events: int | None = Query(default=None, description="Optional event count limit for tests and batch feeds"),
) -> StreamingResponse:
    """
    Server-Sent Events endpoint streaming live RFC 6455 frames and session events.
    Consumed directly by the Next.js frontend dashboard.
    """
    workspace_id = (
        request.headers.get("X-Scintila-Workspace")
        or request.cookies.get("scintila_workspace_id")
    )
    queue = await global_broadcaster.subscribe(workspace_id=workspace_id)

    async def event_generator():
        sent = 0
        yield f"event: connected\ndata: {json.dumps({'message': 'Connected to Scintila live telemetry stream'})}\n\n"
        sent += 1
        if max_events is not None and sent >= max_events:
            await global_broadcaster.unsubscribe(queue)
            return

        try:
            while not getattr(request.app.state, "shutting_down", False):
                if await request.is_disconnected():
                    break
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=0.5)
                    event_type = event.get("type", "frame")
                    payload_json = json.dumps(event.get("data", {}))
                    yield f"event: {event_type}\ndata: {payload_json}\n\n"
                    sent += 1
                    if max_events is not None and sent >= max_events:
                        break
                except asyncio.TimeoutError:
                    if getattr(request.app.state, "shutting_down", False):
                        break
                    yield ": ping\n\n"
        finally:
            await global_broadcaster.unsubscribe(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
