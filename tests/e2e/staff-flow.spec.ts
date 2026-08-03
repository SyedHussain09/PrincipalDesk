import { expect, test } from "@playwright/test";

test("staff self-service correction never exposes management decisions", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Open local guided pilot" }).click();
  await page.goto("/me/requests");

  await expect(page.getByRole("heading", { name: "My records" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve with evidence" })).toHaveCount(0);
  await page.getByRole("button", { name: "Request correction" }).click();
  await page.getByLabel("Requested time").fill("2026-07-30T16:00");
  await page.getByLabel("Explanation").fill("The reception register confirms my checkout.");
  await page.getByRole("button", { name: "Submit request" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Correction request submitted" })
  ).toBeVisible();
});

test("platform owner can create a customer workspace from a private plan", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Open local guided pilot" }).click();
  await page.goto("/platform/tenants");
  await expect(page.getByRole("heading", { name: "Platform control" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Every organization in one place" })
  ).toBeVisible();

  await page.getByRole("button", { name: "Add organization" }).click();
  await expect(page.getByLabel("Private plan")).toHaveValue("90000000-0000-4000-8000-000000000001");
  await expect(page.getByRole("option", { name: "Essential Monthly" })).toHaveCount(1);
  await page.getByLabel("Display name").fill("Arooj Campus");
  await page.getByLabel("Legal name").fill("Arooj Education Services");
  await page.getByLabel("Organization code").fill("arooj-campus");
  await page.getByRole("button", { name: "Create onboarding workspace" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: "Organization created in onboarding state." })
  ).toBeVisible();
  await expect(
    page.locator(".tenant-card-grid article").filter({ hasText: "Arooj Campus" })
  ).toContainText("Essential Monthly");
});
