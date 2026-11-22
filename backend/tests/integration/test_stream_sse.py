import asyncio
import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.interfaces.sse.broadcaster import global_broadcaster


@pytest.mark.asyncio
async def test_sse_broadcaster_pub_sub():
    queue = await global_broadcaster.subscribe()

    global_broadcaster.broadcast("test_event", {"hello": "world"})

    event = await asyncio.wait_for(queue.get(), timeout=1.0)
    assert event["type"] == "test_event"
    assert event["data"]["hello"] == "world"

    await global_broadcaster.unsubscribe(queue)


@pytest.mark.asyncio
async def test_sse_endpoint_receives_broadcast():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        response = await ac.get("/api/v1/stream/events?max_events=1")
        assert response.status_code == 200
        assert "text/event-stream" in response.headers.get("content-type", "")
        assert "connected" in response.text
