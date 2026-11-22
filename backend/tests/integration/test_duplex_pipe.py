import pytest
from app.engine.server import ProxyServer
from app.providers.storage.memory.ring import global_ring_buffer
from tests.mocks.mock_target_server import MockTargetServer
from tests.mocks.mock_ws_client import MockWSClient


@pytest.mark.asyncio
async def test_full_duplex_proxy_e2e_pipeline():
    # Clear ring buffer prior to test
    global_ring_buffer.clear()

    # 1. Start Upstream Mock Target Server on dynamic port
    target_server = MockTargetServer()
    target_port = await target_server.start()

    # 2. Start ProxyServer on dynamic port (port=0) pointing to Target Server
    proxy_server = ProxyServer(
        host="127.0.0.1",
        port=0,
        target_ws_url=f"ws://127.0.0.1:{target_port}",
    )
    await proxy_server.start()
    proxy_port = proxy_server.port

    # 3. Connect Mock Client through the Proxy
    client = MockWSClient(host="127.0.0.1", port=proxy_port)
    await client.connect()

    # Test Case 1: Small text payload (< 125 bytes)
    await client.send_text("Hello from Client via Proxy!")
    frame1 = await client.receive_frame()
    assert frame1["opcode"] == 1
    assert frame1["payload_text"] == "Hello from Client via Proxy!"

    # Test Case 2: Medium payload with 16-bit extended length (> 125 and < 65535 bytes)
    medium_text = "M" * 1500
    await client.send_text(medium_text)
    frame2 = await client.receive_frame()
    assert frame2["opcode"] == 1
    assert len(frame2["payload_text"]) == 1500
    assert frame2["payload_text"] == medium_text

    # Test Case 3: Large payload with 64-bit extended length (> 65535 bytes)
    large_text = "L" * 70000
    await client.send_text(large_text)
    frame3 = await client.receive_frame()
    assert frame3["opcode"] == 1
    assert len(frame3["payload_text"]) == 70000

    # Test Case 4: GraphQL Subscription Handshake and Push
    await client.send_text('{"type":"connection_init"}')
    frame_ack = await client.receive_frame()
    assert "connection_ack" in frame_ack["payload_text"]

    await client.send_text('{"type":"subscribe","id":"1"}')
    frame_next = await client.receive_frame()
    assert "DISPATCHED" in frame_next["payload_text"]

    # 4. Verify Telemetry: In-memory RingBuffer captured frames
    assert global_ring_buffer.size > 0
    recent = global_ring_buffer.get_recent(limit=10)
    # Check that payloads in ring buffer are unmasked and valid
    c2s_frames = [f for f in recent if f.direction == "client_to_server"]
    assert any("connection_init" in f.payload.decode("utf-8", errors="ignore") for f in c2s_frames)

    # 5. Clean teardown
    await client.close()
    await proxy_server.stop()
    await target_server.stop()
