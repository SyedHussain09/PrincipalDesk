from datetime import UTC, datetime
from pathlib import Path
from uuid import UUID

import pytest
from pydantic import ValidationError

from nizamhq_device_bridge.adapters import CsvFolderAdapter, MockAdapter
from nizamhq_device_bridge.models import DeviceTimestamp, EventType
from nizamhq_device_bridge.queue import DurableEventQueue
from nizamhq_device_bridge.runner import run_once

TENANT = UUID("10000000-0000-4000-8000-000000000001")
BRANCH = UUID("20000000-0000-4000-8000-000000000001")
CONNECTION = UUID("d0000000-0000-4000-8000-000000000001")
STAFF = UUID("50000000-0000-4000-8000-000000000001")


def timestamp(key: str = "device-event-000001") -> DeviceTimestamp:
    return DeviceTimestamp(
        tenant_id=TENANT,
        branch_id=BRANCH,
        connection_id=CONNECTION,
        staff_id=STAFF,
        event_type=EventType.CHECK_IN,
        occurred_at=datetime(2026, 7, 30, 3, 30, tzinfo=UTC),
        source_reference="terminal-42",
        idempotency_key=key,
    )


def test_timestamp_requires_timezone() -> None:
    with pytest.raises(ValidationError):
        timestamp().model_copy(update={"occurred_at": datetime(2026, 7, 30, 3, 30)}).model_validate(
            timestamp().model_dump() | {"occurred_at": datetime(2026, 7, 30, 3, 30)}
        )


def test_queue_is_durable_and_idempotent(tmp_path: Path) -> None:
    queue = DurableEventQueue(tmp_path / "queue.sqlite3")
    assert queue.enqueue(timestamp()) is True
    assert queue.enqueue(timestamp()) is False
    assert DurableEventQueue(tmp_path / "queue.sqlite3").count() == 1


def test_csv_adapter_reads_timestamps_only(tmp_path: Path) -> None:
    (tmp_path / "events.csv").write_text(
        "staff_id,event_type,occurred_at,source_reference\n"
        f"{STAFF},check_in,2026-07-30T08:30:00+05:00,row-1\n",
        encoding="utf-8",
    )
    events = list(CsvFolderAdapter(TENANT, BRANCH, CONNECTION, tmp_path).read())
    assert len(events) == 1
    assert "biometric" not in events[0].model_dump()


def test_mock_adapter_produces_stable_schema() -> None:
    adapter = MockAdapter(
        TENANT,
        BRANCH,
        CONNECTION,
        [(STAFF, EventType.CHECK_OUT, datetime(2026, 7, 30, 11, 0, tzinfo=UTC))],
    )
    assert next(iter(adapter.read())).event_type == EventType.CHECK_OUT


def test_failed_sync_remains_queued(tmp_path: Path) -> None:
    class FailingClient:
        def send(self, _event: DeviceTimestamp) -> None:
            raise RuntimeError("secret detail that must not enter durable logs")

    queue = DurableEventQueue(tmp_path / "queue.sqlite3")
    adapter = MockAdapter(
        TENANT,
        BRANCH,
        CONNECTION,
        [(STAFF, EventType.CHECK_IN, datetime(2026, 7, 30, 3, 30, tzinfo=UTC))],
    )
    accepted, sent = run_once(adapter, queue, FailingClient())
    assert (accepted, sent, queue.count()) == (1, 0, 1)
