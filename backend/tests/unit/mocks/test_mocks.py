import pytest
from tests.mocks.mock_target_server import MockTargetServer
from tests.mocks.mock_ws_client import MockWSClient


@pytest.mark.asyncio
async def test_mock_server_and_client_roundtrip():
    server = MockTargetServer()
    port = await server.start()

    client = MockWSClient(host="127.0.0.1", port=port)
    await client.connect()

    # 1. Echo simple text
    await client.send_text("Hello RFC 6455!")
    frame = await client.receive_frame()

    assert frame["opcode"] == 1
    assert frame["payload_text"] == "Hello RFC 6455!"

    # 2. GraphQL connection_init -> connection_ack
    await client.send_text('{"type":"connection_init"}')
    ack_frame = await client.receive_frame()
    assert ack_frame["opcode"] == 1
    assert "connection_ack" in ack_frame["payload_text"]

    await client.close()
    await server.stop()
