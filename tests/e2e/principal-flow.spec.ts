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
  await expect(page.getByRole("status").filter({ hasText: "Decision approved" })).toBeVisible();

  await page.goto("/app/payroll");
  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Payroll draft generated" })
  ).toBeVisible();

  await page.goto("/app/audit");
  await expect(page.getByRole("heading", { name: "Reports and audit" })).toBeVisible();
});

test("principal can add, update and safely offboard people", async ({ page }) => {
  await enterPilot(page);

  await page.goto("/app/people");
  await expect(page.getByRole("heading", { name: "Your team" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Syed Hussain/ })).toBeVisible();
  await expect(page.getByText("Hussain Ali", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Add person" }).first().click();
  await page.getByLabel("Full name").fill("Arooj");
  await page.getByLabel("Job title or designation").fill("Urdu Teacher");
  await page.getByRole("button", { name: /Continue/ }).click();
  await page.getByLabel("Monthly base salary (PKR)").fill("60000");
  await page.getByRole("button", { name: "Create person" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Arooj was added" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Arooj/ })).toBeVisible();

  await page.getByRole("button", { name: /Arooj/ }).click();
  await expect(page.getByRole("heading", { name: "Arooj" })).toBeVisible();
  await page.getByRole("button", { name: "Edit person" }).click();
  await page.getByLabel("Job title").fill("Senior Urdu Teacher");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "details were updated" })).toBeVisible();

  await page.getByRole("button", { name: /Arooj/ }).click();
  await page.getByRole("button", { name: "End employment" }).click();
  await page.getByRole("button", { name: "End employment" }).last().click();
  await expect(
    page.getByRole("status").filter({ hasText: "Historical records were preserved" })
  ).toBeVisible();
});
