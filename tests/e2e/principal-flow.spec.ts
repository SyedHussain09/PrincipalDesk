import { expect, test } from "@playwright/test";

async function enterPilot(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Open local guided pilot" }).click();
  await expect(page).toHaveURL(/\/app\/today$/);
}

test("principal reviews attendance and generates payroll evidence", async ({ page }) => {
  await enterPilot(page);
  await expect(
    page.getByRole("heading", { name: /Good|Today|morning|afternoon/i }).first()
  ).toBeVisible();

  await page.goto("/app/exceptions");
  await expect(page.getByRole("heading", { name: "Attention inbox" })).toBeVisible();
  await page.getByRole("button", { name: "Approve with evidence" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Decision approved" })
  ).toBeVisible();

  await page.goto("/app/payroll");
  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Payroll draft generated" })
  ).toBeVisible();

  await page.goto("/app/audit");
  await expect(page.getByRole("heading", { name: "Reports and audit" })).toBeVisible();
});

test("principal can use the dedicated people, payroll and self-service workspaces", async ({
  page
}) => {
  await enterPilot(page);

  await page.goto("/app/people?view=contracts");
  await expect(page.getByRole("heading", { name: "Effective staff contracts" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Syed Hussain/ })).toBeVisible();
  await expect(page.getByText("Hussain Ali", { exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "Imports" }).click();
  await expect(
    page.getByRole("region", { name: "Validate staff records before creating profiles" })
  ).toBeVisible();
  await expect(page.getByText("Select staff CSV")).toBeVisible();

  await page.goto("/app/payroll?view=adjustments");
  await page.getByRole("button", { name: "Approve proposal" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Adjustment approved" })
  ).toBeVisible();
  await expect(page.getByText("approved", { exact: true })).toBeVisible();

  await page.goto("/me/profile");
  await expect(page.getByRole("heading", { name: "Arooj Fatima" })).toBeVisible();
  await page.getByRole("button", { name: "Request correction" }).click();
  await expect(
    page.getByRole("region", { name: "Request a missing-punch correction" })
  ).toBeVisible();
});
