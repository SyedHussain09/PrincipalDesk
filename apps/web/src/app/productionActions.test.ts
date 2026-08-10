import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  recordPayrollPayment,
  requestReportExport,
  submitLeaveRequest,
  updatePlatformTenantStatus
} from "@nizamhq/data";

afterEach(() => vi.restoreAllMocks());

function rpcClient(rpc: ReturnType<typeof vi.fn>): SupabaseClient {
  return { rpc } as unknown as SupabaseClient;
}

describe("production action repositories", () => {
  it("sends expected state and reason through the tenant lifecycle RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: {}, error: null });
    await updatePlatformTenantStatus(rpcClient(rpc), {
      tenantId: "10000000-0000-4000-8000-000000000001",
      expectedStatus: "active",
      nextStatus: "restricted",
      reason: "Manual commercial restriction"
    });
    expect(rpc).toHaveBeenCalledWith("update_platform_tenant_status", {
      p_tenant_id: "10000000-0000-4000-8000-000000000001",
      p_expected_status: "active",
      p_next_status: "restricted",
      p_reason: "Manual commercial restriction"
    });
  });

  it("submits leave without accepting a caller-supplied staff id", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { id: "leave-1" }, error: null });
    const id = await submitLeaveRequest(rpcClient(rpc), {
      tenantId: "10000000-0000-4000-8000-000000000001",
      leaveTypeId: "c2000000-0000-4000-8000-000000000001",
      startsOn: "2099-01-05",
      endsOn: "2099-01-05",
      dayFraction: 1,
      reason: "Planned family commitment"
    });
    expect(id).toBe("leave-1");
    expect(rpc.mock.calls[0]?.[1]).not.toHaveProperty("p_staff_id");
  });

  it("records payroll payment evidence before any paid state is returned", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: {}, error: null });
    await recordPayrollPayment(rpcClient(rpc), {
      runId: "71000000-0000-4000-8000-000000000001",
      paymentReference: "BANK-2026-08",
      paidAt: "2026-08-10T10:00:00.000Z",
      method: "bank_transfer",
      note: "Bank settlement verified"
    });
    expect(rpc).toHaveBeenCalledWith("record_payroll_payment", {
      p_run_id: "71000000-0000-4000-8000-000000000001",
      p_payment_reference: "BANK-2026-08",
      p_paid_at: "2026-08-10T10:00:00.000Z",
      p_method: "bank_transfer",
      p_note: "Bank settlement verified"
    });
  });

  it("returns a real private report download result", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          export: {
            id: "export-1",
            state: "ready",
            downloadUrl:
              "https://project.supabase.co/storage/v1/object/sign/report-private/file.csv",
            expiresAt: "2026-08-10T10:15:00.000Z",
            filename: "daily-attendance-2026-08-10.csv",
            rowCount: 12,
            format: "csv"
          }
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );
    const client = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: "user-token" } },
          error: null
        })
      }
    } as unknown as SupabaseClient;

    const result = await requestReportExport(
      client,
      "10000000-0000-4000-8000-000000000001",
      "daily_attendance",
      "csv",
      { url: "https://project.supabase.co", anonKey: "anon-key" }
    );
    expect(result.state).toBe("ready");
    expect(result.downloadUrl).toContain("report-private");
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
