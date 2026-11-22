import asyncio
import pytest
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy import select

from app.providers.storage.persistence.base import Base
from app.providers.storage.persistence import database
from app.providers.storage.persistence.models import (
    SessionModel,
    SessionStatus,
    FrameRecordModel,
    FrameDirection,
    Opcode,
)
from app.providers.storage.persistence.spooler import FrameSpooler, global_frame_spooler
from app.engine.server import ProxyServer
from tests.mocks.mock_target_server import MockTargetServer
from tests.mocks.mock_ws_client import MockWSClient


@pytest.mark.asyncio
async def test_frame_spooler_batch_commit():
    """Verifies that FrameSpooler buffers items and commits them in batches."""
    test_engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    test_session_factory = async_sessionmaker(test_engine, expire_on_commit=False, class_=AsyncSession)
    original_factory = database._session_factory
    original_engine = database._engine
    database._session_factory = test_session_factory
    database._engine = test_engine

    try:
        now = datetime.now(timezone.utc)
        # Create parent session
        async with test_session_factory() as db:
            session = SessionModel(
                id="test-session-spooler-1",
                client_ip="127.0.0.1",
                client_port=50000,
                target_url="ws://upstream:8080",
                status=SessionStatus.ACTIVE,
                started_at=now,
                is_recorded=True,
            )
            db.add(session)
            await db.commit()

        spooler = FrameSpooler(batch_size=5, flush_interval_ms=50, max_queue_size=100)
        spooler.start()

        # Enqueue 12 frames (should result in 2 batches of 5 + 1 batch of 2 on flush/interval)
        for i in range(1, 13):
            success = spooler.enqueue({
                "id": f"frame-{i}",
                "session_id": "test-session-spooler-1",
                "sequence_num": i,
                "direction": FrameDirection.CLIENT_TO_SERVER if i % 2 == 1 else FrameDirection.SERVER_TO_CLIENT,
                "opcode": int(Opcode.TEXT),
                "fin": True,
                "masked": (i % 2 == 1),
                "payload_length": 10 + i,
                "payload_text": f'{{"msg": "message_{i}"}}',
                "payload_json": {"msg": f"message_{i}"},
                "delta_ms": 10,
                "frame_timestamp": now,
            })
            assert success is True

        # Wait for flush interval to trigger batch writes
        await asyncio.sleep(0.15)
        await spooler.flush()
        await spooler.stop()

        # Verify all 12 frames were committed
        async with test_session_factory() as db:
            res = await db.execute(
                select(FrameRecordModel)
                .where(FrameRecordModel.session_id == "test-session-spooler-1")
                .order_by(FrameRecordModel.sequence_num.asc())
            )
            frames = res.scalars().all()
            assert len(frames) == 12
            assert frames[0].sequence_num == 1
            assert frames[0].payload_json == {"msg": "message_1"}
            assert frames[11].sequence_num == 12
            assert frames[11].payload_json == {"msg": "message_12"}

    finally:
        database._session_factory = original_factory
        database._engine = original_engine
        await test_engine.dispose()


@pytest.mark.asyncio
async def test_end_to_end_proxy_session_frame_spooling():
    """End-to-end integration test: recorded proxy session streams frames and spools to DB."""
    test_engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    test_session_factory = async_sessionmaker(test_engine, expire_on_commit=False, class_=AsyncSession)
    original_factory = database._session_factory
    original_engine = database._engine
    database._session_factory = test_session_factory
    database._engine = test_engine

    try:
        target_server = MockTargetServer()
        target_port = await target_server.start()

        # Start ProxyServer with recording enabled
        proxy_server = ProxyServer(
            host="127.0.0.1",
            port=0,
            target_ws_url=f"ws://127.0.0.1:{target_port}",
            record_sessions=True,
        )
        await proxy_server.start()

        client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
        await client.connect()

        # Exchange structured messages
        await client.send_text('{"query": "subscription { onMessage { id text } }"}')
        f1 = await client.receive_frame()
        assert 'subscription' in f1["payload_text"]

        await client.send_text('{"query": "mutation { sendMessage(text: \\"hello\\") }"}')
        f2 = await client.receive_frame()
        assert 'mutation' in f2["payload_text"]

        await client.close()
        await proxy_server.stop()
        await target_server.stop()

        # Verify DB records
        async with test_session_factory() as db:
            session_res = await db.execute(select(SessionModel))
            sessions = session_res.scalars().all()
            assert len(sessions) >= 1
            sess = sessions[-1]
            assert sess.is_recorded is True
            assert sess.status in (SessionStatus.CLOSED, SessionStatus.ACTIVE)

            frames_res = await db.execute(
                select(FrameRecordModel)
                .where(FrameRecordModel.session_id == sess.id)
                .order_by(FrameRecordModel.sequence_num.asc())
            )
            frames = frames_res.scalars().all()
            # Must have at least 4 frames: 2 client texts + 2 server echoes + close
            assert len(frames) >= 4

            # Verify sequence ordering & structured JSON parsing
            seqs = [f.sequence_num for f in frames]
            assert seqs == sorted(seqs)
            assert any(f.payload_json is not None for f in frames)

    finally:
        database._session_factory = original_factory
        database._engine = original_engine
        await test_engine.dispose()
