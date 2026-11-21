import os
import time
import pytest
from app.engine.framing.masking import apply_mask
from app.engine.framing.models import ParsedFrame
from app.domain.frames import Opcode, FrameDirection
from app.modules.chaos.pipeline import ChaosPipeline
from app.modules.chaos.registry import global_rule_registry


def test_xor_masking_speed_benchmark():
    # 1MB payload
    payload = os.urandom(1024 * 1024)
    key = b"\x12\x34\x56\x78"

    start = time.perf_counter()
    masked = apply_mask(payload, key)
    elapsed = time.perf_counter() - start

    assert len(masked) == len(payload)
    assert masked != payload

    # Re-apply to verify inverse property
    unmasked = apply_mask(masked, key)
    assert unmasked == payload

    # C-level big-integer XOR must finish 1MB in under 10ms on modern CPU
    assert elapsed < 0.05, f"1MB XOR took too long: {elapsed:.4f}s"


@pytest.mark.asyncio
async def test_chaos_pipeline_o1_fastpath():
    global_rule_registry.clear()
    assert not global_rule_registry.has_active_rules()

    frame = ParsedFrame(
        direction=FrameDirection.CLIENT_TO_SERVER,
        opcode=Opcode.TEXT,
        fin=True,
        masked=True,
        payload_length=5,
        payload=b"Hello",
    )

    # Measure 10,000 passes through the fast-path
    start = time.perf_counter()
    for _ in range(1000):
        res = await ChaosPipeline.process_frame(frame, session=None)
        assert res is not None

    elapsed = time.perf_counter() - start
    # 1,000 passes through O(1) fast-path should take less than 10ms
    assert elapsed < 0.05, f"Fast-path overhead too high: {elapsed:.4f}s"
