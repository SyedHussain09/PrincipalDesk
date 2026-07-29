import { describe, expect, it } from "vitest";
import {
  calculateAttendanceDay,
  deduplicateAttendanceEvents,
  isEmploymentEffective,
  isWithinGeofence,
  type AttendanceEvent,
  type AttendanceCalculationInput
} from "../src";

const shift = {
  startsAtMinutes: 8 * 60 + 30,
  endsAtMinutes: 16 * 60,
  crossesMidnight: false,
  lateGraceMinutes: 10,
  minimumFullDayMinutes: 420,
  minimumHalfDayMinutes: 210
};

function event(
  eventType: "check_in" | "check_out",
  occurredAt: string,
  overrides: Partial<AttendanceEvent> = {}
): AttendanceEvent {
  return {
    id: crypto.randomUUID(),
    tenantId: "10000000-0000-4000-8000-000000000001",
    branchId: "20000000-0000-4000-8000-000000000001",
    staffId: "50000000-0000-4000-8000-000000000001",
    eventType,
    occurredAt,
    receivedAt: occurredAt,
    source: "qr",
    sourceReference: null,
    deviceId: null,
    idempotencyKey: `event-${crypto.randomUUID()}`,
    offlineCreatedAt: null,
    latitude: null,
    longitude: null,
    accuracyMeters: null,
    verificationStatus: "verified",
    metadata: {},
    ...overrides
  };
}

function calculate(events: AttendanceEvent[], overrides: Partial<AttendanceCalculationInput> = {}) {
  return calculateAttendanceDay({
    events,
    shift,
    isHoliday: false,
    isWeeklyOff: false,
    approvedLeave: "none",
    ...overrides
  });
}

describe("mandatory attendance cases", () => {
  it("1. normal check-in and checkout", () => {
    const result = calculate([
      event("check_in", "2026-07-30T08:25:00Z"),
      event("check_out", "2026-07-30T16:05:00Z")
    ]);
    expect(result.status).toBe("present");
    expect(result.workedMinutes).toBe(460);
  });

  it("2. late within grace", () => {
    expect(
      calculate([
        event("check_in", "2026-07-30T08:38:00Z"),
        event("check_out", "2026-07-30T16:00:00Z")
      ]).status
    ).toBe("late_within_grace");
  });

  it("3. late beyond grace", () => {
    expect(
      calculate([
        event("check_in", "2026-07-30T08:42:00Z"),
        event("check_out", "2026-07-30T16:10:00Z")
      ]).status
    ).toBe("late_beyond_grace");
  });

  it("4. early departure", () => {
    expect(
      calculate([
        event("check_in", "2026-07-30T08:20:00Z"),
        event("check_out", "2026-07-30T15:50:00Z")
      ]).exceptionTypes
    ).toContain("early_departure");
  });

  it("5. missing checkout", () => {
    expect(calculate([event("check_in", "2026-07-30T08:20:00Z")]).status).toBe("missing_check_out");
  });

  it("6. missing check-in", () => {
    expect(calculate([event("check_out", "2026-07-30T16:00:00Z")]).status).toBe("missing_check_in");
  });

  it("7. duplicate check-in", () => {
    const result = calculate([
      event("check_in", "2026-07-30T08:20:00Z"),
      event("check_in", "2026-07-30T08:22:00Z"),
      event("check_out", "2026-07-30T16:00:00Z")
    ]);
    expect(result.exceptionTypes).toContain("duplicate_check_in");
  });

  it("8. checkout before check-in", () => {
    const result = calculate([
      event("check_out", "2026-07-30T08:00:00Z"),
      event("check_in", "2026-07-30T09:00:00Z")
    ]);
    expect(result.status).toBe("pending_verification");
    expect(result.exceptionTypes).toContain("impossible_event_order");
  });

  it("9. approved paid leave", () => {
    expect(calculate([], { approvedLeave: "paid" }).status).toBe("on_leave");
  });

  it("10. approved unpaid leave", () => {
    expect(calculate([], { approvedLeave: "unpaid" }).status).toBe("on_leave");
  });

  it("11. half-day leave", () => {
    const result = calculate(
      [event("check_in", "2026-07-30T08:30:00Z"), event("check_out", "2026-07-30T12:10:00Z")],
      { approvedLeave: "half_day" }
    );
    expect(result.status).toBe("present");
    expect(result.exceptionTypes).not.toContain("short_day");
  });

  it("12. weekly off", () => {
    expect(calculate([], { isWeeklyOff: true }).status).toBe("weekly_off");
  });

  it("13. holiday", () => {
    expect(calculate([], { isHoliday: true }).status).toBe("holiday");
  });

  it("14. overnight shift", () => {
    const result = calculateAttendanceDay({
      events: [
        event("check_in", "2026-07-30T22:02:00Z"),
        event("check_out", "2026-07-31T06:05:00Z")
      ],
      shift: { ...shift, startsAtMinutes: 22 * 60, endsAtMinutes: 6 * 60, crossesMidnight: true },
      isHoliday: false,
      isWeeklyOff: false,
      approvedLeave: "none"
    });
    expect(result.status).toBe("late_within_grace");
    expect(result.workedMinutes).toBe(483);
  });

  it("15. staff joins mid-period", () => {
    expect(isEmploymentEffective("2026-07-14", "2026-07-15", null)).toBe(false);
    expect(isEmploymentEffective("2026-07-15", "2026-07-15", null)).toBe(true);
  });

  it("16. staff leaves mid-period", () => {
    expect(isEmploymentEffective("2026-07-20", "2024-01-01", "2026-07-20")).toBe(true);
    expect(isEmploymentEffective("2026-07-21", "2024-01-01", "2026-07-20")).toBe(false);
  });

  it("17. offline event synchronized later", () => {
    const pending = event("check_in", "2026-07-30T08:25:00Z", {
      source: "offline_sync",
      receivedAt: "2026-07-30T19:25:00Z",
      offlineCreatedAt: "2026-07-30T08:25:00Z",
      verificationStatus: "pending"
    });
    expect(calculate([pending]).status).toBe("pending_verification");
  });

  it("18. duplicate offline retry", () => {
    const original = event("check_in", "2026-07-30T08:25:00Z", {
      idempotencyKey: "offline-key-00000001"
    });
    const retry = { ...original, id: crypto.randomUUID(), receivedAt: "2026-07-30T09:00:00Z" };
    expect(deduplicateAttendanceEvents([retry, original])).toEqual([original]);
  });

  it("19. geofence mismatch", () => {
    expect(
      isWithinGeofence(
        { latitude: 31.53037, longitude: 74.368749 },
        { latitude: 31.52037, longitude: 74.358749 },
        180,
        10
      )
    ).toBe(false);
  });

  it("20. correction after original calculation", () => {
    const original = calculate([event("check_in", "2026-07-30T08:25:00Z")]);
    const corrected = calculate([
      event("check_in", "2026-07-30T08:25:00Z"),
      event("check_out", "2026-07-30T16:05:00Z")
    ]);
    expect(original.status).toBe("missing_check_out");
    expect(corrected.status).toBe("present");
  });
});
