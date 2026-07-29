import type { AttendanceEvent, AttendanceStatus } from "./types";

export type ShiftRule = {
  startsAtMinutes: number;
  endsAtMinutes: number;
  crossesMidnight: boolean;
  lateGraceMinutes: number;
  minimumFullDayMinutes: number;
  minimumHalfDayMinutes: number;
};

export type AttendanceCalculationInput = {
  events: readonly AttendanceEvent[];
  shift: ShiftRule;
  isHoliday: boolean;
  isWeeklyOff: boolean;
  approvedLeave: "none" | "paid" | "unpaid" | "half_day";
};

export type AttendanceCalculationResult = {
  status: AttendanceStatus;
  firstCheckIn: string | null;
  lastCheckOut: string | null;
  workedMinutes: number;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  exceptionTypes: string[];
};

export type GeofencePoint = {
  latitude: number;
  longitude: number;
};

function minutesSinceMidnight(value: string): number {
  const date = new Date(value);
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

export function calculateAttendanceDay(
  input: AttendanceCalculationInput
): AttendanceCalculationResult {
  if (input.isHoliday) {
    return emptyResult("holiday");
  }
  if (input.isWeeklyOff) {
    return emptyResult("weekly_off");
  }
  if (input.approvedLeave === "paid" || input.approvedLeave === "unpaid") {
    return emptyResult("on_leave");
  }

  const ordered = deduplicateAttendanceEvents(
    input.events.filter((event) => event.verificationStatus !== "rejected")
  ).sort((left, right) => left.occurredAt.localeCompare(right.occurredAt));
  const checkIns = ordered.filter((event) => event.eventType === "check_in");
  const checkOuts = ordered.filter((event) => event.eventType === "check_out");
  const exceptions: string[] = [];

  if (checkIns.length === 0 && checkOuts.length > 0) exceptions.push("missing_check_in");
  if (checkIns.length > 0 && checkOuts.length === 0) exceptions.push("missing_check_out");
  if (checkIns.length > 1) exceptions.push("duplicate_check_in");
  if (checkOuts.length > 1) exceptions.push("duplicate_check_out");

  const firstCheckIn = checkIns.at(0)?.occurredAt ?? null;
  const lastCheckOut = checkOuts.at(-1)?.occurredAt ?? null;
  if (ordered.some((event) => event.verificationStatus === "pending")) {
    return {
      ...emptyResult("pending_verification"),
      firstCheckIn,
      lastCheckOut,
      exceptionTypes: [...exceptions, "pending_verification"]
    };
  }
  if (firstCheckIn === null) {
    return { ...emptyResult("missing_check_in"), lastCheckOut, exceptionTypes: exceptions };
  }
  if (lastCheckOut === null) {
    return { ...emptyResult("missing_check_out"), firstCheckIn, exceptionTypes: exceptions };
  }

  const startMilliseconds = new Date(firstCheckIn).getTime();
  const endMilliseconds = new Date(lastCheckOut).getTime();
  if (endMilliseconds < startMilliseconds) {
    exceptions.push("impossible_event_order");
    return {
      ...emptyResult("pending_verification"),
      firstCheckIn,
      lastCheckOut,
      exceptionTypes: exceptions
    };
  }

  const workedMinutes = Math.floor((endMilliseconds - startMilliseconds) / 60_000);
  const lateMinutes = Math.max(0, minutesSinceMidnight(firstCheckIn) - input.shift.startsAtMinutes);
  const earlyDepartureMinutes = Math.max(
    0,
    input.shift.endsAtMinutes - minutesSinceMidnight(lastCheckOut)
  );
  let status: AttendanceStatus =
    lateMinutes === 0
      ? "present"
      : lateMinutes <= input.shift.lateGraceMinutes
        ? "late_within_grace"
        : "late_beyond_grace";

  if (workedMinutes < input.shift.minimumHalfDayMinutes) {
    status = "absent";
    exceptions.push("insufficient_worked_minutes");
  } else if (
    workedMinutes < input.shift.minimumFullDayMinutes &&
    input.approvedLeave !== "half_day"
  ) {
    exceptions.push("short_day");
  }
  if (earlyDepartureMinutes > 0) exceptions.push("early_departure");

  return {
    status,
    firstCheckIn,
    lastCheckOut,
    workedMinutes,
    lateMinutes,
    earlyDepartureMinutes,
    exceptionTypes: exceptions
  };
}

export function deduplicateAttendanceEvents(events: readonly AttendanceEvent[]): AttendanceEvent[] {
  const earliestByKey = new Map<string, AttendanceEvent>();
  for (const event of events) {
    const existing = earliestByKey.get(event.idempotencyKey);
    if (!existing || event.receivedAt < existing.receivedAt) {
      earliestByKey.set(event.idempotencyKey, event);
    }
  }
  return [...earliestByKey.values()];
}

export function isEmploymentEffective(
  localDate: string,
  joinedOn: string,
  exitedOn: string | null
): boolean {
  return localDate >= joinedOn && (exitedOn === null || localDate <= exitedOn);
}

export function isWithinGeofence(
  event: GeofencePoint,
  branch: GeofencePoint,
  radiusMeters: number,
  accuracyMeters = 0
): boolean {
  if (!Number.isFinite(radiusMeters) || radiusMeters <= 0) {
    throw new Error("Geofence radius must be positive.");
  }
  const radians = (degrees: number) => degrees * (Math.PI / 180);
  const latitudeDelta = radians(branch.latitude - event.latitude);
  const longitudeDelta = radians(branch.longitude - event.longitude);
  const firstLatitude = radians(event.latitude);
  const secondLatitude = radians(branch.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  const distanceMeters = 6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
  return distanceMeters + Math.max(0, accuracyMeters) <= radiusMeters;
}

function emptyResult(status: AttendanceStatus): AttendanceCalculationResult {
  return {
    status,
    firstCheckIn: null,
    lastCheckOut: null,
    workedMinutes: 0,
    lateMinutes: 0,
    earlyDepartureMinutes: 0,
    exceptionTypes: []
  };
}
