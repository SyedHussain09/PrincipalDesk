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

test("platform owner pilot can open platform administration", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Open local guided pilot" }).click();
  await page.goto("/platform/tenants");
  await expect(page.getByRole("heading", { name: "Platform control" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Every organization in one place" })
  ).toBeVisible();
});
