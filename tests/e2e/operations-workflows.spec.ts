import { expect, test } from "@playwright/test";

async function enterPilot(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Open local guided pilot" }).click();
  await expect(page).toHaveURL(/\/app\/today$/);
}

test("self-service routes have distinct jobs and leave submission is usable", async ({ page }) => {
  await enterPilot(page);

  await page.goto("/me/today");
  await expect(page.getByRole("heading", { name: "My day" })).toBeVisible();
  await page.getByRole("button", { name: "Report attendance issue" }).click();
  await expect(page).toHaveURL(/\/me\/requests\?compose=correction$/);
  await expect(
    page.getByRole("heading", { name: "Request a missing-punch correction" })
  ).toBeVisible();

  await page.goto("/me/history");
  await expect(page.getByRole("heading", { name: "Attendance history" })).toBeVisible();

  await page.goto("/me/leave");
  await expect(page.getByRole("heading", { name: "My leave" })).toBeVisible();
  await page.getByRole("button", { name: "Request leave" }).click();
  await expect(page.getByRole("heading", { name: "Request time away" })).toBeVisible();
  const startsOn = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const endsOn = new Date(Date.now() + 8 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Starts on").fill(startsOn);
  await page.getByLabel("Ends on").fill(endsOn);
  await page.getByLabel("Reason").fill("Family commitment requiring planned time away.");
  await page.getByRole("button", { name: "Submit leave request" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Leave request submitted" })
  ).toBeVisible();

  await page.goto("/me/profile");
  await expect(page.getByRole("heading", { name: "My profile" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Arooj Fatima" })).toBeVisible();
  await expect(page.getByText("principal@principaldesk.local")).toBeVisible();
});

test("leave management primary action opens the visible leave request", async ({ page }) => {
  await enterPilot(page);
  await page.goto("/app/leave");
  await expect(page.getByRole("heading", { name: "Leave requests" })).toBeVisible();
  await page.getByRole("button", { name: "Review next leave request" }).click();
  await expect(page.getByRole("heading", { name: "Leave begins today" })).toBeVisible();
  await page.getByRole("button", { name: "Approve with evidence" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Decision approved" })).toBeVisible();
});

test("report cards request distinct downloadable report types", async ({ page }) => {
  await enterPilot(page);
  await page.goto("/app/reports");
  await expect(page.getByRole("heading", { name: "Choose the report you need" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Export audit CSV", exact: true })).toHaveCount(0);

  const [attendanceDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export Daily attendance CSV" }).click()
  ]);
  expect(attendanceDownload.suggestedFilename()).toContain("daily-attendance");

  const [payrollDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export Payroll summary CSV" }).click()
  ]);
  expect(payrollDownload.suggestedFilename()).toContain("payroll-summary");

  await page.goto("/app/audit");
  await expect(page.getByRole("button", { name: "Export audit CSV", exact: true })).toBeVisible();
});

test("payroll controls persist each guarded pilot workflow step", async ({ page }) => {
  await enterPilot(page);
  await page.goto("/app/payroll");
  await expect(page.getByRole("heading", { name: "July 2026" })).toBeVisible();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("button", { name: "Approve payroll" })).toBeDisabled();

  await page.getByRole("link", { name: "Adjustments" }).click();
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByRole("status").filter({ hasText: "adjustment rejected" })).toBeVisible();

  await page.getByRole("link", { name: "Run control" }).click();
  await page.getByRole("button", { name: "Approve payroll" }).click();
  await page.getByRole("button", { name: "Lock payroll evidence" }).click();

  await page.getByRole("link", { name: "Payment evidence" }).click();
  await page.getByLabel("Payment reference").fill("BANK-BATCH-2026-08");
  await page.getByLabel("Evidence note").fill("Verified against the signed bank settlement batch.");
  await page.getByRole("button", { name: "Record payment evidence" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Payment evidence recorded" })
  ).toBeVisible();
});

test("settings exposes persisted values and no local-only checklist in the pilot", async ({
  page
}) => {
  await enterPilot(page);
  await page.goto("/app/settings");
  await expect(page.getByRole("heading", { name: "Horizon Learning Network" })).toBeVisible();
  await expect(page.getByLabel("Attendance day closes")).toBeDisabled();
  await expect(page.getByRole("heading", { name: "Tenant setup checklist" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save organization settings" })).toHaveCount(0);
});
