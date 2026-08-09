import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("public login has no automatically detectable accessibility violations", async ({ page }) => {
  await page.goto("/login");
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("mobile Today and attendance workbench have no serious violations", async ({
  page
}, testInfo) => {
  test.skip(!testInfo.project.name.includes("mobile"), "Mobile-specific audit");
  await page.goto("/login");
  await page.getByRole("button", { name: "Open local guided pilot" }).click();
  for (const path of ["/app/today", "/app/attendance", "/app/people"]) {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  }
});
