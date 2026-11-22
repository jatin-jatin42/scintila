import asyncio
import time
import pytest
from app.domain.rules import ChaosRule, ChaosActionType, RuleTargetDirection
from app.engine.server import ProxyServer
from app.modules.chaos.registry import global_rule_registry
from tests.mocks.mock_target_server import MockTargetServer
from tests.mocks.mock_ws_client import MockWSClient


@pytest.fixture(autouse=True)
def clean_rules():
    global_rule_registry.clear()
    yield
    global_rule_registry.clear()


@pytest.mark.asyncio
async def test_chaos_delay_action_roundtrip():
    # 1. Register 150ms latency rule on server_to_client frames
    delay_rule = ChaosRule(
        id="delay-server-push",
        action=ChaosActionType.DELAY,
        direction=RuleTargetDirection.SERVER_TO_CLIENT,
        duration_ms=150,
        enabled=True,
    )
    global_rule_registry.register(delay_rule)

    target_server = MockTargetServer()
    target_port = await target_server.start()

    proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
    await proxy_server.start()

    client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
    await client.connect()

    start_time = time.monotonic()
    await client.send_text("Measure latency")
    frame = await client.receive_frame()
    elapsed = time.monotonic() - start_time

    assert frame["payload_text"] == "Measure latency"
    assert elapsed >= 0.14  # Verified 150ms delay injected!

    await client.close()
    await proxy_server.stop()
    await target_server.stop()


@pytest.mark.asyncio
async def test_chaos_drop_action_selective():
    # 2. Register Drop rule only for client-to-server frames matching specific JSON payload
    drop_rule = ChaosRule(
        id="drop-sensitive-event",
        action=ChaosActionType.DROP,
        direction=RuleTargetDirection.CLIENT_TO_SERVER,
        json_path_filter="type",
        expected_value="skip_me",
        enabled=True,
    )
    global_rule_registry.register(drop_rule)

    target_server = MockTargetServer()
    target_port = await target_server.start()

    proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
    await proxy_server.start()

    client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
    await client.connect()

    # Send dropped event
    await client.send_text('{"type":"skip_me","data":"secret"}')
    await asyncio.sleep(0.05)
    # Ensure target server NEVER received the dropped frame
    assert not any("skip_me" in f["text"] for f in target_server.received_frames)

    # Send normal event
    await client.send_text('{"type":"allow_me","data":"public"}')
    frame = await client.receive_frame()
    assert "allow_me" in frame["payload_text"]
    assert any("allow_me" in f["text"] for f in target_server.received_frames)

    await client.close()
    await proxy_server.stop()
    await target_server.stop()


@pytest.mark.asyncio
async def test_chaos_corrupt_action():
    # 3. Register Corrupt rule on server_to_client frames
    corrupt_rule = ChaosRule(
        id="corrupt-payload",
        action=ChaosActionType.CORRUPT,
        direction=RuleTargetDirection.SERVER_TO_CLIENT,
        enabled=True,
    )
    global_rule_registry.register(corrupt_rule)

    target_server = MockTargetServer()
    target_port = await target_server.start()

    proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
    await proxy_server.start()

    client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
    await client.connect()

    await client.send_text("Standard clean payload")
    frame = await client.receive_frame()

    # Verified payload was mutated and prepended with malformed syntax
    assert "malformed_syntax" in frame["payload_text"]

    await client.close()
    await proxy_server.stop()
    await target_server.stop()


@pytest.mark.asyncio
async def test_chaos_fragmentation_action():
    # 4. Register Fragment rule on server_to_client frames
    fragment_rule = ChaosRule(
        id="fragment-stream",
        action=ChaosActionType.FRAGMENT,
        direction=RuleTargetDirection.SERVER_TO_CLIENT,
        enabled=True,
    )
    global_rule_registry.register(fragment_rule)

    target_server = MockTargetServer()
    target_port = await target_server.start()

    proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
    await proxy_server.start()

    client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
    await client.connect()

    await client.send_text("LongPayloadToBeFragmentedAcrossFrames")

    # Read Fragment 1: FIN=False, Opcode=1 (Text)
    frag1 = await client.receive_frame()
    assert frag1["fin"] is False
    assert frag1["opcode"] == 1

    # Read Fragment 2: FIN=True, Opcode=0 (Continuation)
    frag2 = await client.receive_frame()
    assert frag2["fin"] is True
    assert frag2["opcode"] == 0

    # Combined reconstructed payload
    assert frag1["payload_text"] + frag2["payload_text"] == "LongPayloadToBeFragmentedAcrossFrames"

    await client.close()
    await proxy_server.stop()
    await target_server.stop()


@pytest.mark.asyncio
async def test_chaos_zombie_silent_half_open():
    # 5. Register Zombie rule triggered when client sends 'kill_radio'
    zombie_rule = ChaosRule(
        id="simulate-dead-radio",
        action=ChaosActionType.ZOMBIE,
        direction=RuleTargetDirection.CLIENT_TO_SERVER,
        json_path_filter="command",
        expected_value="kill_radio",
        enabled=True,
    )
    global_rule_registry.register(zombie_rule)

    target_server = MockTargetServer()
    target_port = await target_server.start()

    proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
    await proxy_server.start()

    client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
    await client.connect()

    # Trigger zombie drop
    await client.send_text('{"command":"kill_radio"}')
    await asyncio.sleep(0.05)

    # Next message sent by client will be silently dropped without socket closing
    await client.send_text('{"ping":"heartbeat"}')

    # Client attempts to receive with timeout: must timeout because socket is in zombie state!
    with pytest.raises(asyncio.TimeoutError):
        await asyncio.wait_for(client.receive_frame(), timeout=0.1)

    # The socket remains physically open at TCP level (no TCP RST/FIN sent by proxy!)
    assert client.writer.is_closing() is False

    await client.close()
    await proxy_server.stop()
    await target_server.stop()
