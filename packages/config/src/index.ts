export const productConfig = {
  name: "NizamHQ",
  shortName: "Nizam",
  promise: "Know who is present, resolve what needs attention, and close payroll with confidence.",
  headline: "Your staff day, under control.",
  supportLine: "Live attendance, leave decisions, and payroll-ready records in one calm workspace.",
  defaultLocale: "en",
  supportedLocales: ["en", "ur"],
  defaultCurrency: "PKR",
  defaultTimezone: "Asia/Karachi",
  version: "0.1.0",
  attendanceCalculationVersion: 1,
  payrollCalculationVersion: 1,
  eventSchemaVersion: 1
} as const;

export type ProductLocale = (typeof productConfig.supportedLocales)[number];
