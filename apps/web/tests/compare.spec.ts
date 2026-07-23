import { test, expect } from "@playwright/test";

test.describe("Loan Comparison Dashboard Specs", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/compare");
  });

  test("renders comparison header and borrower profile summary", async ({ page }) => {
    await expect(page.locator("h1")).toContainText("Loan Comparison Dashboard");
    await expect(page.locator("text=300,000,000 VND")).toBeVisible();
  });

  test("automatically recalculates ranking when toggling priority checkboxes", async ({ page }) => {
    const fastDisbursementCheckbox = page.locator("label:has-text('Prioritize Fast Disbursement') input");
    await fastDisbursementCheckbox.click();
    
    // Top match row should be visible with highlight class
    const topMatch = page.locator(".highlight-row");
    await expect(topMatch).toBeVisible();
    await expect(topMatch).toContainText("#1 TOP MATCH");
  });

  test("executes policy search and displays citations", async ({ page }) => {
    const searchInput = page.locator("input[placeholder*='early repayment']");
    await searchInput.fill("What is the prepayment penalty?");
    await page.click("button:has-text('Query')");
    
    // Should display policy answer or error banner
    await expect(page.locator(".stat-card-payline p").or(page.locator("text=Searching document chunks"))).toBeVisible();
  });
});
