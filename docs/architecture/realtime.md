# Realtime design

Realtime publication is intentionally narrow: `attendance_days`, `attendance_exceptions`, `leave_requests`, `payroll_runs`, and `notifications`.

The web client subscribes only for the active tenant/branch/date and treats messages as invalidation signals. It refetches validated repository queries instead of reconstructing authoritative domain state from arbitrary payloads. RLS applies to Realtime authorization; Tenant A/B tests must also exercise a real hosted or local WebSocket connection before release.

Connection states are `connecting`, `connected`, `degraded`, and `offline`. The “Live” badge is displayed only for a healthy channel. On error or timeout the badge changes, polling/refocus recovery remains available, and no attendance event is lost because ingestion does not depend on Realtime.

High-volume raw `attendance_events` are not published to every client. Derived days and exception deltas are sufficient for Today and reduce exposure and bandwidth.
