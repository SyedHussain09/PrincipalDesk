from __future__ import annotations

import structlog

from .adapters import TimestampAdapter
from .client import NizamIngestClient
from .queue import DurableEventQueue

log = structlog.get_logger()


def run_once(
    adapter: TimestampAdapter,
    queue: DurableEventQueue,
    client: NizamIngestClient,
) -> tuple[int, int]:
    accepted = sum(1 for event in adapter.read() if queue.enqueue(event))
    sent = 0
    for queue_id, event in queue.pending():
        queue.mark_sending(queue_id)
        try:
            client.send(event)
        except Exception as error:
            queue.mark_failed(queue_id, type(error).__name__)
            log.warning("timestamp_sync_failed", queue_id=queue_id, error_type=type(error).__name__)
        else:
            queue.acknowledge(queue_id)
            sent += 1
    log.info("device_sync_complete", accepted=accepted, sent=sent, remaining=queue.count())
    return accepted, sent
