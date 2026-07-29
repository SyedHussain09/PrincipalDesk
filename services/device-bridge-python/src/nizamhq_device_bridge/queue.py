from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterator
from pathlib import Path

from .models import DeviceTimestamp


class DurableEventQueue:
    def __init__(self, database_path: Path) -> None:
        self._path = database_path.resolve()
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self._path)
        connection.row_factory = sqlite3.Row
        connection.execute("pragma journal_mode = WAL")
        connection.execute("pragma synchronous = FULL")
        return connection

    def _initialize(self) -> None:
        with self._connect() as connection:
            connection.execute(
                """
                create table if not exists event_queue (
                  id integer primary key autoincrement,
                  idempotency_key text not null unique,
                  payload_json text not null,
                  state text not null default 'queued'
                    check (state in ('queued', 'sending', 'failed')),
                  attempt_count integer not null default 0,
                  last_error text,
                  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
                )
                """
            )

    def enqueue(self, event: DeviceTimestamp) -> bool:
        with self._connect() as connection:
            cursor = connection.execute(
                """
                insert into event_queue (idempotency_key, payload_json)
                values (?, ?)
                on conflict (idempotency_key) do nothing
                """,
                (event.idempotency_key, event.model_dump_json()),
            )
            return cursor.rowcount == 1

    def pending(self, limit: int = 100) -> Iterator[tuple[int, DeviceTimestamp]]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                select id, payload_json from event_queue
                where state in ('queued', 'failed')
                order by id
                limit ?
                """,
                (limit,),
            ).fetchall()
        for row in rows:
            yield int(row["id"]), DeviceTimestamp.model_validate(json.loads(row["payload_json"]))

    def mark_sending(self, queue_id: int) -> None:
        with self._connect() as connection:
            connection.execute(
                """
                update event_queue
                set state = 'sending', attempt_count = attempt_count + 1
                where id = ?
                """,
                (queue_id,),
            )

    def mark_failed(self, queue_id: int, redacted_error: str) -> None:
        with self._connect() as connection:
            connection.execute(
                "update event_queue set state = 'failed', last_error = ? where id = ?",
                (redacted_error[:300], queue_id),
            )

    def acknowledge(self, queue_id: int) -> None:
        with self._connect() as connection:
            connection.execute("delete from event_queue where id = ?", (queue_id,))

    def count(self) -> int:
        with self._connect() as connection:
            result = connection.execute("select count(*) from event_queue").fetchone()
            return int(result[0]) if result else 0
