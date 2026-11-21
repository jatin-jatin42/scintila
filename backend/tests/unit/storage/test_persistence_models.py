import pytest
import pytest_asyncio
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy import select

from app.providers.storage.persistence.base import Base
from app.providers.storage.persistence.models import (
    SessionModel,
    SessionStatus,
    FrameRecordModel,
    FrameDirection,
    Opcode,
    ChaosRuleModel,
    ChaosActionType,
    RuleTargetDirection,
    AnomalyModel,
    AnomalySeverity,
    AnomalyType,
    ReplayJobModel,
    ReplayJobStatus,
)


@pytest_asyncio.fixture
async def async_db_session():
    # Use in-memory SQLite with aiosqlite for fast isolated schema testing
    engine = create_async_engine("sqlite+aiosqlite:///:memory:", echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
    async with session_factory() as session:
        yield session

    await engine.dispose()


@pytest.mark.asyncio
async def test_session_lifecycle_and_relationship_cascade(async_db_session: AsyncSession):
    now = datetime.now(timezone.utc)

    # 1. Create Session
    session = SessionModel(
        client_ip="127.0.0.1",
        client_port=54321,
        target_url="ws://localhost:3000/graphql",
        subprotocol="graphql-transport-ws",
        status=SessionStatus.ACTIVE,
        started_at=now,
        is_recorded=True,
    )
    async_db_session.add(session)
    await async_db_session.flush()

    assert session.id is not None
    assert session.status == SessionStatus.ACTIVE
    assert session.created_at is not None

    # 2. Add Frame Record linked to Session
    frame = FrameRecordModel(
        session_id=session.id,
        sequence_num=1,
        direction=FrameDirection.CLIENT_TO_SERVER,
        opcode=int(Opcode.TEXT),
        fin=True,
        masked=True,
        payload_length=24,
        payload_text='{"type":"connection_init"}',
        payload_json={"type": "connection_init"},
        delta_ms=0,
        frame_timestamp=now,
    )
    async_db_session.add(frame)

    # 3. Add Anomaly linked to Session
    anomaly = AnomalyModel(
        session_id=session.id,
        anomaly_type=AnomalyType.ACK_DRIFT,
        severity=AnomalySeverity.HIGH,
        title="Ack Drift Detected",
        description="Server connection_ack took 1200ms (> 200ms baseline)",
        evidence_frame_ids=[frame.id],
        suggested_action="Check backend connection pool",
    )
    async_db_session.add(anomaly)
    await async_db_session.commit()

    # Query with relationships loaded
    stmt = select(SessionModel).where(SessionModel.id == session.id)
    result = await async_db_session.execute(stmt)
    loaded_session = result.scalar_one()

    # Ensure relations exist
    frames_stmt = select(FrameRecordModel).where(FrameRecordModel.session_id == session.id)
    frames_res = await async_db_session.execute(frames_stmt)
    frames = frames_res.scalars().all()
    assert len(frames) == 1
    assert frames[0].payload_json == {"type": "connection_init"}

    anomalies_stmt = select(AnomalyModel).where(AnomalyModel.session_id == session.id)
    anomalies_res = await async_db_session.execute(anomalies_stmt)
    anomalies = anomalies_res.scalars().all()
    assert len(anomalies) == 1
    assert anomalies[0].severity == AnomalySeverity.HIGH

    # 4. Cascade Delete Test
    await async_db_session.delete(loaded_session)
    await async_db_session.commit()

    frames_remaining = (await async_db_session.execute(select(FrameRecordModel))).scalars().all()
    anomalies_remaining = (await async_db_session.execute(select(AnomalyModel))).scalars().all()
    assert len(frames_remaining) == 0
    assert len(anomalies_remaining) == 0


@pytest.mark.asyncio
async def test_chaos_rule_model_metadata_and_persistence(async_db_session: AsyncSession):
    rule = ChaosRuleModel(
        name="Delay Order Subscription",
        description="Injects 1500ms jitter on order update stream",
        action=ChaosActionType.DELAY,
        direction=RuleTargetDirection.SERVER_TO_CLIENT,
        duration_ms=1500,
        target_opcode=int(Opcode.TEXT),
        matcher_config={"path": "type", "equals": "next"},
        enabled=True,
    )
    async_db_session.add(rule)
    await async_db_session.commit()

    result = await async_db_session.execute(select(ChaosRuleModel).where(ChaosRuleModel.id == rule.id))
    persisted = result.scalar_one()

    assert persisted.name == "Delay Order Subscription"
    assert persisted.action == ChaosActionType.DELAY
    assert persisted.matcher_config["equals"] == "next"
    assert persisted.enabled is True


@pytest.mark.asyncio
async def test_replay_job_model_persistence(async_db_session: AsyncSession):
    now = datetime.now(timezone.utc)
    session = SessionModel(
        client_ip="10.0.0.1",
        client_port=4433,
        target_url="ws://localhost:3000",
        started_at=now,
    )
    async_db_session.add(session)
    await async_db_session.flush()

    job = ReplayJobModel(
        source_session_id=session.id,
        target_url="ws://staging-app:3000",
        speed_factor=2.0,
        status=ReplayJobStatus.PENDING,
        total_frames=150,
        sent_frames=0,
    )
    async_db_session.add(job)
    await async_db_session.commit()

    loaded = (await async_db_session.execute(select(ReplayJobModel).where(ReplayJobModel.id == job.id))).scalar_one()
    assert loaded.status == ReplayJobStatus.PENDING
    assert loaded.speed_factor == 2.0
    assert loaded.total_frames == 150
