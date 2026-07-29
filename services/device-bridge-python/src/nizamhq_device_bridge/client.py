from __future__ import annotations

import httpx
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential_jitter

from .models import DeviceTimestamp


class NizamIngestClient:
    def __init__(self, supabase_url: str, scoped_device_token: str) -> None:
        self._endpoint = f"{supabase_url.rstrip('/')}/functions/v1/attendance-ingest"
        self._token = scoped_device_token

    @retry(
        retry=retry_if_exception_type((httpx.ConnectError, httpx.ReadTimeout)),
        wait=wait_exponential_jitter(initial=1, max=15),
        stop=stop_after_attempt(4),
        reraise=True,
    )
    def send(self, event: DeviceTimestamp) -> None:
        payload = {
            "tenantId": str(event.tenant_id),
            "branchId": str(event.branch_id),
            "connectionId": str(event.connection_id),
            "staffId": str(event.staff_id),
            "eventType": event.event_type.value,
            "occurredAt": event.occurred_at.isoformat(),
            "source": "external_device",
            "sourceReference": event.source_reference,
            "idempotencyKey": event.idempotency_key,
            "metadata": {"bridgeSchema": "1.0.0"},
        }
        with httpx.Client(timeout=15.0) as client:
            response = client.post(
                self._endpoint,
                json=payload,
                headers={
                    "x-device-token": self._token,
                    "x-request-id": event.idempotency_key[-36:],
                },
            )
        response.raise_for_status()
