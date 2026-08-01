export const productConfig = {
  name: "PrincipalDesk",
  shortName: "PrincipalDesk",
  promise:
    "See what matters, decide with confidence, and keep every staff day beautifully under control.",
  headline: "Lead every staff day with clarity.",
  supportLine:
    "Attendance, people, leave, and payroll-ready decisions—organized in one calm, responsive workspace.",
  defaultLocale: "en",
  supportedLocales: ["en", "ur"],
  defaultCurrency: "PKR",
  defaultTimezone: "Asia/Karachi",
  version: "1.0.0",
  attendanceCalculationVersion: 1,
  payrollCalculationVersion: 1,
  eventSchemaVersion: 1
} as const;

export const businessConfig = {
  legalName: "PrincipalDesk",
  publicName: "PrincipalDesk",
  registeredCompany: false,
  country: "Pakistan",
  city: "Gujranwala",
  addressLabel: "Gujranwala, Pakistan",
  supportAvailability: "24/7",
  supportEmail: "xbotstartup@gmail.com",
  securityEmail: "xbotstartup@gmail.com",
  hosting: {
    provider: "Netlify",
    usesCustomDomain: false,
    domainLabel: "principaldesk.netlify.app",
    publicSiteUrl: "https://principaldesk.netlify.app"
  },
  whatsapp: {
    displayNumber: "+92 326 1331555",
    internationalDigits: "923261331555",
    businessDisplayName: "PrincipalDesk",
    salesMessage:
      "Assalam-o-Alaikum PrincipalDesk. I want to discuss a monthly subscription for my organization.",
    supportMessage:
      "Assalam-o-Alaikum PrincipalDesk Support. I need help with my organization account.",
    renewalMessage: "Assalam-o-Alaikum PrincipalDesk. I want to discuss my subscription renewal."
  },
  subscriptions: {
    primaryInterval: "month",
    supportedIntervals: ["month", "year"],
    collectionMethod: "manual",
    publicPricing: false
  }
} as const;

export function createWhatsAppUrl(message: string): string {
  return `https://wa.me/${businessConfig.whatsapp.internationalDigits}?text=${encodeURIComponent(message)}`;
}

export type ProductLocale = (typeof productConfig.supportedLocales)[number];
