import pytest
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.providers.storage.persistence.base import Base
from app.providers.storage.persistence import database
from app.providers.storage.persistence.models import SessionModel, SessionStatus, FrameRecordModel, FrameDirection


@pytest.mark.asyncio
async def test_sessions_api_endpoints():
    test_engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    test_session_factory = async_sessionmaker(test_engine, expire_on_commit=False, class_=AsyncSession)
    original_factory = database._session_factory
    original_engine = database._engine
    database._session_factory = test_session_factory
    database._engine = test_engine

    try:
        # Seed a test workspace, session, and frame
        now = datetime.now(timezone.utc)
        from app.providers.storage.persistence.models.workspaces.workspace_model import WorkspaceModel
        async with test_session_factory() as db:
            ws = WorkspaceModel(
                id="ws-test-1",
                owner_token="owner-test-1",
                name="Session 1",
                last_active_at=now,
            )
            db.add(ws)
            await db.flush()

            session = SessionModel(
                workspace_id=ws.id,
                client_ip="192.168.1.100",
                client_port=54321,
                target_url="ws://backend:3000/graphql",
                subprotocol="graphql-transport-ws",
                status=SessionStatus.CLOSED,
                started_at=now,
                ended_at=now,
                duration_ms=500,
                frames_c2s=10,
                frames_s2c=15,
                bytes_transferred=4096,
                close_code=1000,
                is_recorded=True,
            )
            db.add(session)
            await db.flush()

            frame = FrameRecordModel(
                session_id=session.id,
                sequence_num=1,
                direction=FrameDirection.CLIENT_TO_SERVER,
                opcode=1,
                fin=True,
                masked=True,
                payload_length=24,
                payload_text='{"type":"connection_init"}',
                payload_json={"type": "connection_init"},
                delta_ms=0,
                frame_timestamp=now,
            )
            db.add(frame)
            await db.commit()
            seeded_session_id = session.id

        transport = ASGITransport(app=app)
        headers = {"X-Scintila-Owner": "owner-test-1", "X-Scintila-Workspace": "ws-test-1"}
        async with AsyncClient(transport=transport, base_url="http://test", headers=headers) as ac:
            # 1. List sessions
            list_res = await ac.get("/api/v1/sessions")
            assert list_res.status_code == 200
            sessions_data = list_res.json()
            assert len(sessions_data) >= 1
            assert any(s["id"] == seeded_session_id for s in sessions_data)

            # 2. Get specific session
            detail_res = await ac.get(f"/api/v1/sessions/{seeded_session_id}")
            assert detail_res.status_code == 200
            detail = detail_res.json()
            assert detail["client_ip"] == "192.168.1.100"
            assert detail["close_code"] == 1000

            # 3. Get session frames
            frames_res = await ac.get(f"/api/v1/sessions/{seeded_session_id}/frames")
            assert frames_res.status_code == 200
            frames = frames_res.json()
            assert len(frames) == 1
            assert frames[0]["sequence_num"] == 1
            assert frames[0]["payload_text"] == '{"type":"connection_init"}'
            assert frames[0]["payload_json"] == {"type": "connection_init"}

            # 4. 404 for unknown session
            not_found = await ac.get("/api/v1/sessions/unknown-id-12345")
            assert not_found.status_code == 404
    finally:
        database._session_factory = original_factory
        database._engine = original_engine
        await test_engine.dispose()
