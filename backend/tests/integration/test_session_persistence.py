import asyncio
import pytest
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy import select
from app.providers.storage.persistence.base import Base
from app.providers.storage.persistence import database
from app.providers.storage.persistence.models import SessionModel
from app.engine.server import ProxyServer
from tests.mocks.mock_target_server import MockTargetServer
from tests.mocks.mock_ws_client import MockWSClient


@pytest.mark.asyncio
async def test_proxy_session_persists_to_database():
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

        proxy_server = ProxyServer(host="127.0.0.1", port=0, target_ws_url=f"ws://127.0.0.1:{target_port}")
        await proxy_server.start()

        client = MockWSClient(host="127.0.0.1", port=proxy_server.port)
        await client.connect()

        # Send 2 text messages
        await client.send_text("Frame One")
        f1 = await client.receive_frame()
        assert f1["payload_text"] == "Frame One"

        await client.send_text("Frame Two")
        f2 = await client.receive_frame()
        assert f2["payload_text"] == "Frame Two"

        # Close client cleanly (sends Close opcode 0x8)
        await client.close()

        # Allow async DB persistence task to write
        await asyncio.sleep(0.15)

        # Query database and verify session was persisted with exact stats!
        async with test_session_factory() as db:
            result = await db.execute(select(SessionModel))
            persisted_sessions = result.scalars().all()

            assert len(persisted_sessions) >= 1
            latest = persisted_sessions[-1]
            assert latest.frames_c2s == 3  # 2 text frames + 1 close frame
            assert latest.frames_s2c >= 2  # At least 2 echo frames
            assert latest.bytes_transferred > 0
            assert latest.close_code == 1000

        await proxy_server.stop()
        await target_server.stop()
    finally:
        database._session_factory = original_factory
        database._engine = original_engine
        await test_engine.dispose()
