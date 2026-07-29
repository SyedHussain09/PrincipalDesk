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
  await expect(page.getByRole("status")).toContainText("Decision approved");

  await page.goto("/app/payroll");
  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(page.getByRole("status")).toContainText("Payroll draft generated");

  await page.goto("/app/audit");
  await expect(page.getByRole("heading", { name: "Reports and audit" })).toBeVisible();
});
