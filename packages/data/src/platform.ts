import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { invokeAuthenticatedEdgeFunction, type EdgeFunctionRuntimeConfig } from "./edgeFunctions";

export type TenantCommercialState =
  "onboarding" | "active" | "restricted" | "suspended" | "archived";
export type SubscriptionState =
  "trialing" | "active" | "grace" | "restricted" | "suspended" | "cancelled";
export type BillingInterval = "month" | "year";

export type PlatformTenant = {
  id: string;
  displayName: string;
  legalName: string;
  slug: string;
  status: TenantCommercialState;
  branchCount: number;
  activeStaff: number;
  createdAt: string;
};

export type PlatformPlan = {
  id: string;
  code: string;
  name: string;
  description: string;
  billingInterval: BillingInterval;
  branchLimit: number | null;
  staffLimit: number | null;
  deviceBridgeLimit: number | null;
  enabledModules: string[];
  isActive: boolean;
};

export type PlatformSubscription = {
  id: string;
  tenantId: string;
  tenantName: string;
  planId: string;
  planName: string;
  billingInterval: BillingInterval;
  state: SubscriptionState;
  startsOn: string;
  renewsOn: string | null;
  externalReference: string | null;
};

export type PlatformPayment = {
  id: string;
  tenantId: string;
  tenantName: string;
  subscriptionId: string;
  amountPaisa: number;
  currencyCode: string;
  billingInterval: BillingInterval;
  receivedOn: string;
  periodEndsOn: string;
  externalReference: string;
  paymentMethod: string;
  state: "recorded" | "verified" | "reversed";
};

export type PlatformCommercialSnapshot = {
  tenants: PlatformTenant[];
  plans: PlatformPlan[];
  subscriptions: PlatformSubscription[];
  payments: PlatformPayment[];
  updatedAt: string;
};

export type ManualPaymentInput = {
  subscriptionId: string;
  amountPaisa: number;
  receivedOn: string;
  periodEndsOn: string;
  externalReference: string;
  paymentMethod: string;
  notes: string;
};

export type CreatePlatformTenantInput = {
  displayName: string;
  legalName: string;
  slug: string;
  planId: string;
  startsOn: string;
  renewsOn: string | null;
};

export type UpdatePlatformPlanInput = {
  planId: string;
  name: string;
  description: string;
  billingInterval: BillingInterval;
  branchLimit: number;
  staffLimit: number;
  deviceBridgeLimit: number;
  enabledModules: string[];
};

export type InviteTenantOwnerInput = {
  tenantId: string;
  fullName: string;
  email: string;
};

export type InviteTenantOwnerResult = {
  userId: string;
  delivery: "invite" | "recovery";
};

export type TenantNotificationPreferences = {
  attendance: boolean;
  leave: boolean;
  payroll: boolean;
};

export type TenantWorkspaceSettings = {
  tenantId: string;
  version: number;
  timezone: string;
  locale: string;
  attendanceDayCloseTime: string;
  payrollDay: number;
  enabledLocales: string[];
  dateFormat: "dd MMM yyyy" | "dd-MM-yyyy" | "yyyy-MM-dd";
  supportEmail: string | null;
  notificationPreferences: TenantNotificationPreferences;
  updatedAt: string;
};

export type UpdateTenantWorkspaceSettingsInput = Omit<
  TenantWorkspaceSettings,
  "tenantId" | "version" | "updatedAt" | "notificationPreferences"
> & {
  tenantId: string;
  expectedVersion: number;
  notificationPreferences: TenantNotificationPreferences;
  reason: string;
};

const tenantSchema = z.object({
  id: z.string(),
  display_name: z.string(),
  legal_name: z.string(),
  slug: z.string(),
  status: z.enum(["onboarding", "active", "restricted", "suspended", "archived"]),
  created_at: z.string()
});

const planSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  description: z.string(),
  billing_interval: z.enum(["month", "year"]),
  is_active: z.boolean()
});

const entitlementSchema = z.object({
  plan_id: z.string(),
  entitlement_key: z.string(),
  limit_value: z.number().int().nullable(),
  enabled: z.boolean()
});

const subscriptionSchema = z.object({
  id: z.string(),
  tenant_id: z.string(),
  plan_id: z.string(),
  state: z.enum(["trialing", "active", "grace", "restricted", "suspended", "cancelled"]),
  starts_on: z.string(),
  renews_on: z.string().nullable(),
  external_reference: z.string().nullable()
});

const tenantReferenceSchema = z.object({ tenant_id: z.string() });

const paymentSchema = z.object({
  id: z.string(),
  tenant_id: z.string(),
  subscription_id: z.string(),
  amount_paisa: z.coerce.number(),
  currency_code: z.string(),
  billing_interval: z.enum(["month", "year"]),
  received_on: z.string(),
  period_ends_on: z.string(),
  external_reference: z.string(),
  payment_method: z.string(),
  state: z.enum(["recorded", "verified", "reversed"])
});

const notificationPreferencesSchema = z
  .object({
    attendance: z.boolean().default(true),
    leave: z.boolean().default(true),
    payroll: z.boolean().default(false)
  })
  .default({ attendance: true, leave: true, payroll: false });

const workspaceSettingsSchema = z.object({
  tenant_id: z.string(),
  version: z.number().int().positive(),
  attendance_day_close_time: z.string(),
  payroll_day: z.number().int().min(1).max(28),
  enabled_locales: z.array(z.string()),
  date_format: z.enum(["dd MMM yyyy", "dd-MM-yyyy", "yyyy-MM-dd"]),
  support_email: z.string().nullable(),
  settings: z.record(z.string(), z.unknown()),
  updated_at: z.string()
});

const tenantLocaleSchema = z.object({ timezone: z.string(), locale: z.string() });

function mapWorkspaceSettings(value: unknown, tenantValue: unknown): TenantWorkspaceSettings {
  const row = workspaceSettingsSchema.parse(value);
  const tenant = tenantLocaleSchema.parse(tenantValue);
  const preferences = notificationPreferencesSchema.parse(row.settings["notificationPreferences"]);
  return {
    tenantId: row.tenant_id,
    version: row.version,
    timezone: tenant.timezone,
    locale: tenant.locale,
    attendanceDayCloseTime: row.attendance_day_close_time,
    payrollDay: row.payroll_day,
    enabledLocales: row.enabled_locales,
    dateFormat: row.date_format,
    supportEmail: row.support_email,
    notificationPreferences: preferences,
    updatedAt: row.updated_at
  };
}

function ensure(
  error: { code?: string; message?: string } | null,
  operation: string
): asserts error is null {
  if (error) {
    throw new Error(
      `${operation}:${error.code ?? "query_failed"}:${error.message ?? "request_failed"}`
    );
  }
}

export async function fetchPlatformCommercialSnapshot(
  client: SupabaseClient
): Promise<PlatformCommercialSnapshot> {
  const [
    tenantResponse,
    planResponse,
    entitlementResponse,
    subscriptionResponse,
    branchResponse,
    staffResponse,
    paymentResponse
  ] = await Promise.all([
    client
      .from("tenants")
      .select("id,display_name,legal_name,slug,status,created_at")
      .order("display_name"),
    client
      .from("plans")
      .select("id,code,name,description,billing_interval,is_active")
      .order("name"),
    client
      .from("plan_entitlements")
      .select("plan_id,entitlement_key,limit_value,enabled")
      .is("effective_to", null),
    client
      .from("subscriptions")
      .select("id,tenant_id,plan_id,state,starts_on,renews_on,external_reference"),
    client.from("branches").select("tenant_id").eq("is_active", true),
    client.from("staff").select("tenant_id").eq("employment_status", "active"),
    client
      .from("subscription_payment_records")
      .select(
        "id,tenant_id,subscription_id,amount_paisa,currency_code,billing_interval,received_on,period_ends_on,external_reference,payment_method,state"
      )
      .order("received_on", { ascending: false })
      .limit(100)
  ]);

  ensure(tenantResponse.error, "platform_tenants");
  ensure(planResponse.error, "platform_plans");
  ensure(entitlementResponse.error, "platform_entitlements");
  ensure(subscriptionResponse.error, "platform_subscriptions");
  ensure(branchResponse.error, "platform_branches");
  ensure(staffResponse.error, "platform_staff");
  ensure(paymentResponse.error, "platform_payments");

  const tenantRows = z.array(tenantSchema).parse(tenantResponse.data);
  const planRows = z.array(planSchema).parse(planResponse.data);
  const entitlementRows = z.array(entitlementSchema).parse(entitlementResponse.data);
  const subscriptionRows = z.array(subscriptionSchema).parse(subscriptionResponse.data);
  const branchRows = z.array(tenantReferenceSchema).parse(branchResponse.data);
  const staffRows = z.array(tenantReferenceSchema).parse(staffResponse.data);
  const paymentRows = z.array(paymentSchema).parse(paymentResponse.data);

  const tenantNames = new Map(tenantRows.map((row) => [row.id, row.display_name]));
  const plansById = new Map(planRows.map((row) => [row.id, row]));
  const countByTenant = (rows: Array<{ tenant_id: string }>, tenantId: string) =>
    rows.filter((row) => row.tenant_id === tenantId).length;
  const limitFor = (planId: string, key: string) =>
    entitlementRows.find(
      (row) => row.plan_id === planId && row.entitlement_key === key && row.enabled
    )?.limit_value ?? null;

  return {
    tenants: tenantRows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      legalName: row.legal_name,
      slug: row.slug,
      status: row.status,
      branchCount: countByTenant(branchRows, row.id),
      activeStaff: countByTenant(staffRows, row.id),
      createdAt: row.created_at
    })),
    plans: planRows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      billingInterval: row.billing_interval,
      branchLimit: limitFor(row.id, "branches"),
      staffLimit: limitFor(row.id, "active_staff"),
      deviceBridgeLimit: limitFor(row.id, "device_bridge"),
      enabledModules: entitlementRows
        .filter(
          (entitlement) =>
            entitlement.plan_id === row.id &&
            entitlement.enabled &&
            entitlement.entitlement_key.startsWith("module.")
        )
        .map((entitlement) => entitlement.entitlement_key.slice("module.".length)),
      isActive: row.is_active
    })),
    subscriptions: subscriptionRows.map((row) => {
      const plan = plansById.get(row.plan_id);
      return {
        id: row.id,
        tenantId: row.tenant_id,
        tenantName: tenantNames.get(row.tenant_id) ?? "Organization",
        planId: row.plan_id,
        planName: plan?.name ?? "Private plan",
        billingInterval: plan?.billing_interval ?? "month",
        state: row.state,
        startsOn: row.starts_on,
        renewsOn: row.renews_on,
        externalReference: row.external_reference
      };
    }),
    payments: paymentRows.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id,
      tenantName: tenantNames.get(row.tenant_id) ?? "Organization",
      subscriptionId: row.subscription_id,
      amountPaisa: row.amount_paisa,
      currencyCode: row.currency_code,
      billingInterval: row.billing_interval,
      receivedOn: row.received_on,
      periodEndsOn: row.period_ends_on,
      externalReference: row.external_reference,
      paymentMethod: row.payment_method,
      state: row.state
    })),
    updatedAt: new Date().toISOString()
  };
}

export async function updatePlatformTenantStatus(
  client: SupabaseClient,
  input: {
    tenantId: string;
    expectedStatus: TenantCommercialState;
    nextStatus: TenantCommercialState;
    reason: string;
  }
): Promise<void> {
  const { error } = await client.rpc("update_platform_tenant_status", {
    p_tenant_id: input.tenantId,
    p_expected_status: input.expectedStatus,
    p_next_status: input.nextStatus,
    p_reason: input.reason
  });
  ensure(error, "platform_tenant_status");
}

export async function fetchTenantWorkspaceSettings(
  client: SupabaseClient,
  tenantId: string
): Promise<TenantWorkspaceSettings> {
  const [settingsResponse, tenantResponse] = await Promise.all([
    client
      .from("tenant_settings")
      .select(
        "tenant_id,version,attendance_day_close_time,payroll_day,enabled_locales,date_format,support_email,settings,updated_at"
      )
      .eq("tenant_id", tenantId)
      .is("archived_at", null)
      .single(),
    client.from("tenants").select("timezone,locale").eq("id", tenantId).single()
  ]);
  ensure(settingsResponse.error, "tenant_workspace_settings");
  ensure(tenantResponse.error, "tenant_workspace_tenant");
  return mapWorkspaceSettings(settingsResponse.data, tenantResponse.data);
}

export async function updateTenantWorkspaceSettings(
  client: SupabaseClient,
  input: UpdateTenantWorkspaceSettingsInput
): Promise<TenantWorkspaceSettings> {
  const { data, error } = await client.rpc("update_tenant_workspace_settings", {
    p_tenant_id: input.tenantId,
    p_expected_version: input.expectedVersion,
    p_timezone: input.timezone,
    p_locale: input.locale,
    p_attendance_day_close_time: input.attendanceDayCloseTime,
    p_payroll_day: input.payrollDay,
    p_enabled_locales: input.enabledLocales,
    p_date_format: input.dateFormat,
    p_support_email: input.supportEmail?.trim() || null,
    p_notification_preferences: input.notificationPreferences,
    p_reason: input.reason
  });
  ensure(error, "tenant_workspace_settings_update");
  return mapWorkspaceSettings(data, { timezone: input.timezone, locale: input.locale });
}

export async function updatePlatformSubscriptionState(
  client: SupabaseClient,
  subscriptionId: string,
  state: SubscriptionState
): Promise<void> {
  const { error } = await client.from("subscriptions").update({ state }).eq("id", subscriptionId);
  ensure(error, "platform_subscription_state");
}

export async function recordManualSubscriptionPayment(
  client: SupabaseClient,
  input: ManualPaymentInput
): Promise<string> {
  const { data, error } = await client.rpc("record_manual_subscription_payment", {
    p_subscription_id: input.subscriptionId,
    p_amount_paisa: input.amountPaisa,
    p_received_on: input.receivedOn,
    p_period_ends_on: input.periodEndsOn,
    p_external_reference: input.externalReference,
    p_payment_method: input.paymentMethod,
    p_notes: input.notes
  });
  ensure(error, "record_manual_subscription_payment");
  return z.string().parse(data);
}

export async function createPlatformTenant(
  client: SupabaseClient,
  input: CreatePlatformTenantInput
): Promise<string> {
  const { data, error } = await client.rpc("create_platform_tenant", {
    p_display_name: input.displayName,
    p_legal_name: input.legalName,
    p_slug: input.slug,
    p_plan_id: input.planId,
    p_starts_on: input.startsOn,
    p_renews_on: input.renewsOn
  });
  ensure(error, "create_platform_tenant");
  return z.string().parse(data);
}

export async function updatePlatformPlan(
  client: SupabaseClient,
  input: UpdatePlatformPlanInput
): Promise<void> {
  const { error } = await client.rpc("update_private_plan", {
    p_plan_id: input.planId,
    p_name: input.name,
    p_description: input.description,
    p_billing_interval: input.billingInterval,
    p_branch_limit: input.branchLimit,
    p_staff_limit: input.staffLimit,
    p_device_bridge_limit: input.deviceBridgeLimit,
    p_enabled_modules: input.enabledModules
  });
  ensure(error, "update_private_plan");
}

export async function invitePlatformTenantOwner(
  client: SupabaseClient,
  input: InviteTenantOwnerInput,
  runtime: EdgeFunctionRuntimeConfig
): Promise<InviteTenantOwnerResult> {
  const data = await invokeAuthenticatedEdgeFunction(client, runtime, "invite-tenant-owner", input);
  return z.object({ userId: z.string(), delivery: z.enum(["invite", "recovery"]) }).parse(data);
}

export function getPilotPlatformCommercialSnapshot(): PlatformCommercialSnapshot {
  return {
    tenants: [
      {
        id: "10000000-0000-4000-8000-000000000001",
        displayName: "Horizon Learning Network",
        legalName: "Horizon Learning Network",
        slug: "horizon-learning",
        status: "active",
        branchCount: 2,
        activeStaff: 24,
        createdAt: "2026-07-01T08:00:00.000Z"
      },
      {
        id: "10000000-0000-4000-8000-000000000002",
        displayName: "Cedar Grove Academy",
        legalName: "Cedar Grove Academy",
        slug: "cedar-grove",
        status: "onboarding",
        branchCount: 1,
        activeStaff: 42,
        createdAt: "2026-07-15T09:00:00.000Z"
      }
    ],
    plans: [
      {
        id: "90000000-0000-4000-8000-000000000001",
        code: "ESSENTIAL-MONTHLY",
        name: "Essential Monthly",
        description: "Private monthly plan for one organization campus.",
        billingInterval: "month",
        branchLimit: 1,
        staffLimit: 75,
        deviceBridgeLimit: 0,
        enabledModules: ["attendance", "leave", "calendar", "people", "payroll", "reports"],
        isActive: true
      },
      {
        id: "90000000-0000-4000-8000-000000000002",
        code: "NETWORK-MONTHLY",
        name: "Network Monthly",
        description: "Private monthly multi-campus operations plan.",
        billingInterval: "month",
        branchLimit: 10,
        staffLimit: 1000,
        deviceBridgeLimit: 10,
        enabledModules: [
          "attendance",
          "leave",
          "calendar",
          "people",
          "payroll",
          "reports",
          "audit"
        ],
        isActive: true
      },
      {
        id: "90000000-0000-4000-8000-000000000003",
        code: "NETWORK-YEARLY",
        name: "Network Yearly",
        description: "Private yearly multi-campus operations plan.",
        billingInterval: "year",
        branchLimit: 10,
        staffLimit: 1000,
        deviceBridgeLimit: 10,
        enabledModules: [
          "attendance",
          "leave",
          "calendar",
          "people",
          "payroll",
          "reports",
          "audit"
        ],
        isActive: true
      }
    ],
    subscriptions: [
      {
        id: "91000000-0000-4000-8000-000000000001",
        tenantId: "10000000-0000-4000-8000-000000000001",
        tenantName: "Horizon Learning Network",
        planId: "90000000-0000-4000-8000-000000000002",
        planName: "Network Monthly",
        billingInterval: "month",
        state: "active",
        startsOn: "2026-07-01",
        renewsOn: "2026-08-01",
        externalReference: "PD-DEMO-0001"
      },
      {
        id: "91000000-0000-4000-8000-000000000002",
        tenantId: "10000000-0000-4000-8000-000000000002",
        tenantName: "Cedar Grove Academy",
        planId: "90000000-0000-4000-8000-000000000001",
        planName: "Essential Monthly",
        billingInterval: "month",
        state: "trialing",
        startsOn: "2026-07-15",
        renewsOn: "2026-08-15",
        externalReference: null
      }
    ],
    payments: [
      {
        id: "92000000-0000-4000-8000-000000000001",
        tenantId: "10000000-0000-4000-8000-000000000001",
        tenantName: "Horizon Learning Network",
        subscriptionId: "91000000-0000-4000-8000-000000000001",
        amountPaisa: 0,
        currencyCode: "PKR",
        billingInterval: "month",
        receivedOn: "2026-07-01",
        periodEndsOn: "2026-08-01",
        externalReference: "PD-DEMO-0001",
        paymentMethod: "Manual",
        state: "verified"
      }
    ],
    updatedAt: new Date().toISOString()
  };
}
