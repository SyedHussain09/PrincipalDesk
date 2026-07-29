from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class EventType(StrEnum):
    CHECK_IN = "check_in"
    CHECK_OUT = "check_out"


class DeviceTimestamp(BaseModel):
    model_config = ConfigDict(frozen=True)

    tenant_id: UUID
    branch_id: UUID
    connection_id: UUID
    staff_id: UUID
    event_type: EventType
    occurred_at: datetime
    source_reference: str = Field(min_length=1, max_length=200)
    idempotency_key: str = Field(min_length=16, max_length=160)

    @field_validator("occurred_at")
    @classmethod
    def timestamp_requires_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("occurred_at must include a timezone offset")
        return value


class BridgeSettings(BaseModel):
    model_config = ConfigDict(frozen=True)

    supabase_url: str = Field(pattern=r"^https?://")
    tenant_id: UUID
    branch_id: UUID
    connection_id: UUID
    adapter: str = Field(pattern=r"^(mock|csv_folder)$")
    csv_folder: str | None = None
    poll_seconds: int = Field(default=30, ge=5, le=3600)

    @field_validator("csv_folder")
    @classmethod
    def csv_folder_required_for_adapter(cls, value: str | None, info):
        if info.data.get("adapter") == "csv_folder" and not value:
            raise ValueError("csv_folder is required for the csv_folder adapter")
        return value
