import asyncio
import pytest
from app.core.config import settings
from app.domain.rules import ChaosRule, ChaosActionType, RuleTargetDirection
from app.engine.server import ProxyServer
from app.modules.chaos.registry import global_rule_registry
from tests.mocks.mock_target_server import MockTargetServer
from tests.mocks.mock_ws_client import MockWSClient


@pytest.mark.asyncio
async def test_delay_action_backpressure_bounded_queue():
    # Set low queue limit to trigger backpressure in test
    original_limit = settings.MAX_DELAY_QUEUE_SIZE
    settings.MAX_DELAY_QUEUE_SIZE = 4

    try:
        # Register a 50ms delay rule
        rule = ChaosRule(
            id="test-backpressure-delay",
            action=ChaosActionType.DELAY,
            direction=RuleTargetDirection.SERVER_TO_CLIENT,
            duration_ms=50,
            enabled=True,
        )
        global_rule_registry.register(rule)

        target_server = MockTargetServer()
        target_port = await target_server.start()

        proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
        await proxy_server.start()

        client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
        await client.connect()

        # Send 10 rapid messages
        for i in range(10):
            await client.send_text(f"msg_{i}")

        # Receive all 10 messages: verify all complete without packet loss or queue starvation
        received = []
        for _ in range(10):
            f = await client.receive_frame()
            received.append(f["payload_text"])

        assert len(received) == 10
        assert received[0] == "msg_0"
        assert received[-1] == "msg_9"

        await client.close()
        await proxy_server.stop()
        await target_server.stop()
    finally:
        settings.MAX_DELAY_QUEUE_SIZE = original_limit
        global_rule_registry.clear()
