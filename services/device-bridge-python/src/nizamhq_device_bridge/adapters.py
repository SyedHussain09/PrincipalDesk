from __future__ import annotations

import csv
from collections.abc import Iterable
from datetime import datetime
from pathlib import Path
from typing import Protocol
from uuid import UUID

from .models import DeviceTimestamp, EventType


class TimestampAdapter(Protocol):
    def read(self) -> Iterable[DeviceTimestamp]: ...


class MockAdapter:
    def __init__(
        self,
        tenant_id: UUID,
        branch_id: UUID,
        connection_id: UUID,
        events: Iterable[tuple[UUID, EventType, datetime]],
    ) -> None:
        self._tenant_id = tenant_id
        self._branch_id = branch_id
        self._connection_id = connection_id
        self._events = tuple(events)

    def read(self) -> Iterable[DeviceTimestamp]:
        for sequence, (staff_id, event_type, occurred_at) in enumerate(self._events, start=1):
            reference = f"mock-{sequence}-{occurred_at.isoformat()}"
            yield DeviceTimestamp(
                tenant_id=self._tenant_id,
                branch_id=self._branch_id,
                connection_id=self._connection_id,
                staff_id=staff_id,
                event_type=event_type,
                occurred_at=occurred_at,
                source_reference=reference,
                idempotency_key=f"mock:{self._connection_id}:{reference}",
            )


class CsvFolderAdapter:
    required_columns = {"staff_id", "event_type", "occurred_at", "source_reference"}

    def __init__(self, tenant_id: UUID, branch_id: UUID, connection_id: UUID, folder: Path) -> None:
        self._tenant_id = tenant_id
        self._branch_id = branch_id
        self._connection_id = connection_id
        self._folder = folder.resolve()

    def read(self) -> Iterable[DeviceTimestamp]:
        if not self._folder.exists():
            return
        for file_path in sorted(self._folder.glob("*.csv")):
            with file_path.open("r", encoding="utf-8-sig", newline="") as handle:
                reader = csv.DictReader(handle)
                if not self.required_columns.issubset(reader.fieldnames or []):
                    raise ValueError(f"{file_path.name} is missing required timestamp columns")
                for row_number, row in enumerate(reader, start=2):
                    reference = str(row["source_reference"])
                    yield DeviceTimestamp(
                        tenant_id=self._tenant_id,
                        branch_id=self._branch_id,
                        connection_id=self._connection_id,
                        staff_id=UUID(str(row["staff_id"])),
                        event_type=EventType(str(row["event_type"])),
                        occurred_at=datetime.fromisoformat(str(row["occurred_at"])),
                        source_reference=reference,
                        idempotency_key=f"csv:{self._connection_id}:{file_path.name}:{row_number}:{reference}",
                    )
