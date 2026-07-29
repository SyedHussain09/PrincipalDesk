import type { AttentionItem, StaffTodayStatus, TodaySummary } from "@nizamhq/domain";

export type TenantMembership = {
  id: string;
  tenantId: string;
  tenantName: string;
  branchIds: string[];
  roleNames: string[];
  capabilities: string[];
};

export type BranchOption = {
  id: string;
  name: string;
  code: string;
};

export type PayrollReadiness = {
  periodId: string;
  label: string;
  state: "not_started" | "draft" | "review" | "approved" | "locked" | "paid";
  resolvedDays: number;
  totalDays: number;
  blockingCases: number;
  isStale: boolean;
};

export type TodayWorkspace = {
  summary: TodaySummary;
  staff: StaffTodayStatus[];
  attention: AttentionItem[];
  payroll: PayrollReadiness;
};

export type AuthenticatedContext = {
  userId: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
  memberships: TenantMembership[];
};
