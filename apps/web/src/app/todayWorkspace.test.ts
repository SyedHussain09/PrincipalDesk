import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchTodayWorkspace } from "@nizamhq/data";

type QueryResponse = { data: unknown; error: null };

function createQuery(response: QueryResponse) {
  const query = {
    select: () => query,
    eq: () => query,
    neq: () => query,
    order: () => query,
    limit: () => query,
    maybeSingle: () => Promise.resolve(response),
    then: <TResult1 = QueryResponse, TResult2 = never>(
      onfulfilled?: ((value: QueryResponse) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ) => Promise.resolve(response).then(onfulfilled, onrejected)
  };
  return query;
}

function createEmptyWorkspaceClient(): SupabaseClient {
  const responses: Record<string, QueryResponse> = {
    today_summaries: { data: null, error: null },
    current_staff_status: { data: [], error: null },
    attention_inbox: { data: [], error: null },
    payroll_readiness: { data: null, error: null }
  };
  return {
    from: (table: string) => createQuery(responses[table] ?? { data: [], error: null })
  } as unknown as SupabaseClient;
}

describe("fetchTodayWorkspace", () => {
  it("renders a safe zero-state for a newly provisioned tenant", async () => {
    const workspace = await fetchTodayWorkspace(
      createEmptyWorkspaceClient(),
      "tenant-1",
      "branch-1",
      "2026-08-05"
    );

    expect(workspace.summary).toMatchObject({
      localDate: "2026-08-05",
      expected: 0,
      present: 0,
      payrollBlocking: 0
    });
    expect(workspace.staff).toEqual([]);
    expect(workspace.attention).toEqual([]);
    expect(workspace.payroll).toEqual({
      periodId: "",
      label: "Payroll setup pending",
      state: "not_started",
      resolvedDays: 0,
      totalDays: 0,
      blockingCases: 0,
      isStale: false
    });
  });
});
