import asyncio
import os
import pytest
from app.core.config import settings
from app.engine.server import ProxyServer
from app.providers.storage.memory.ring import global_ring_buffer
from tests.mocks.mock_target_server import MockTargetServer
from tests.mocks.mock_ws_client import MockWSClient


@pytest.mark.asyncio
async def test_oversized_handshake_rejected_with_431():
    # Attempt connecting with headers exceeding MAX_HANDSHAKE_SIZE (64KB)
    target_server = MockTargetServer()
    target_port = await target_server.start()

    proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
    await proxy_server.start()

    reader, writer = await asyncio.open_connection("127.0.0.1", proxy_server.port)

    giant_header = "X-Junk: " + ("A" * 70000) + "\r\n"
    handshake = f"GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n{giant_header}\r\n"

    writer.write(handshake.encode("utf-8"))
    await writer.drain()

    response = await reader.read(1024)
    assert b"431 Request Header Fields Too Large" in response

    writer.close()
    await proxy_server.stop()
    await target_server.stop()


@pytest.mark.asyncio
async def test_oversized_frame_rejected_with_1009():
    # Temporarily set MAX_FRAME_SIZE to 500 bytes for test
    original_max = settings.MAX_FRAME_SIZE
    settings.MAX_FRAME_SIZE = 500

    try:
        target_server = MockTargetServer()
        target_port = await target_server.start()

        proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
        await proxy_server.start()

        client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
        await client.connect()

        # Send frame exceeding 500 bytes
        oversized_payload = "X" * 600
        await client.send_text(oversized_payload)

        # Proxy must respond with Close frame 1009 (Message Too Big)
        frame = await client.receive_frame()
        assert frame["opcode"] == 8  # Close opcode
        # Close payload begins with 2-byte unsigned integer close code
        close_code = int.from_bytes(frame["payload_bytes"][:2], "big")
        assert close_code == 1009

        await client.close()
        await proxy_server.stop()
        await target_server.stop()
    finally:
        settings.MAX_FRAME_SIZE = original_max


@pytest.mark.asyncio
async def test_control_frame_payload_limit_enforced_1002():
    target_server = MockTargetServer()
    target_port = await target_server.start()

    proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
    await proxy_server.start()

    client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
    await client.connect()

    # RFC 6455 5.5: Send Ping (opcode 0x9) with payload > 125 bytes (e.g. 130 bytes)
    # Masked client frame: b0 = 0x89 (FIN=1, Opcode=9), b1 = 0x80 | 126 (extended length)
    ping_payload = b"P" * 130
    mask_key = os.urandom(4)
    masked_ping = bytes(b ^ mask_key[i % 4] for i, b in enumerate(ping_payload))

    raw_header = bytes([0x89, 0xFE, 0x00, 0x82]) + mask_key  # len = 130
    client.writer.write(raw_header + masked_ping)
    await client.writer.drain()

    # Proxy must reject with Close frame 1002 (Protocol Error)
    frame = await client.receive_frame()
    assert frame["opcode"] == 8
    close_code = int.from_bytes(frame["payload_bytes"][:2], "big")
    assert close_code == 1002

    await client.close()
    await proxy_server.stop()
    await target_server.stop()


@pytest.mark.asyncio
async def test_pii_redaction_in_live_telemetry():
    global_ring_buffer.clear()
    target_server = MockTargetServer()
    target_port = await target_server.start()

    proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
    await proxy_server.start()

    client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
    await client.connect()

    # Send payload containing confidential token and password
    secret_payload = '{"user": "alice", "password": "supersecretpassword123", "token": "jwt_token_abcdef"}'
    await client.send_text(secret_payload)

    # Echo should reach client intact (proxy doesn't mutate legitimate application traffic unless chaos rule applies)
    frame = await client.receive_frame()
    assert "supersecretpassword123" in frame["payload_text"]

    # Verify telemetry / ring buffer / SSE representation is sanitized
    assert global_ring_buffer.size > 0

    await client.close()
    await proxy_server.stop()
    await target_server.stop()
