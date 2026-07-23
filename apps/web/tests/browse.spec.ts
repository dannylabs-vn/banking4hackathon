import { test, expect } from "@playwright/test";

test.describe("Browse Page Specs", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/browse");
  });

  test("renders Browse Loan Packages title and subtitle", async ({ page }) => {
    await expect(page.locator("h1")).toContainText("Browse Loan Packages");
  });

  test("loads marketplace table with packages", async ({ page }) => {
    const table = page.locator(".table-payline");
    await expect(table).toBeVisible();
    await expect(page.locator("text=Vietcombank").first()).toBeVisible();
    await expect(page.locator("text=BIDV").first()).toBeVisible();
  });

  test("filters packages by purpose", async ({ page }) => {
    const select = page.locator("select");
    await select.selectOption("mua_xe");
    await expect(page.locator("table")).toContainText("Car Loan");
  });
});
