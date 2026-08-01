from __future__ import annotations

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path
from uuid import UUID

import keyring
import structlog

from .adapters import CsvFolderAdapter, MockAdapter
from .client import NizamIngestClient
from .models import BridgeSettings, EventType
from .queue import DurableEventQueue
from .runner import run_once


def main() -> None:
    parser = argparse.ArgumentParser(description="PrincipalDesk attendance timestamp bridge")
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--queue", type=Path, default=Path("principaldesk-device-queue.sqlite3"))
    args = parser.parse_args()

    structlog.configure(processors=[structlog.processors.JSONRenderer()])
    settings = BridgeSettings.model_validate(json.loads(args.config.read_text(encoding="utf-8")))
    token = keyring.get_password("principaldesk-device-bridge", str(settings.connection_id))
    if not token:
        raise SystemExit(
            "Scoped device credential is not available in the operating-system keyring."
        )

    if settings.adapter == "csv_folder":
        adapter = CsvFolderAdapter(
            settings.tenant_id,
            settings.branch_id,
            settings.connection_id,
            Path(settings.csv_folder or ""),
        )
    else:
        adapter = MockAdapter(
            settings.tenant_id,
            settings.branch_id,
            settings.connection_id,
            [
                (
                    UUID("50000000-0000-4000-8000-000000000001"),
                    EventType.CHECK_IN,
                    datetime.now(UTC),
                )
            ],
        )
    client = NizamIngestClient(settings.supabase_url, token)
    run_once(adapter, DurableEventQueue(args.queue), client)


if __name__ == "__main__":
    main()
