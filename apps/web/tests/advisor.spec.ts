import { test, expect } from "@playwright/test";

test.describe("AI Advisor Specs", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/advisor");
  });

  test("renders AI Advisor welcome prompt and chat window", async ({ page }) => {
    await expect(page.locator("h1")).toContainText("AI Loan Advisor");
    await expect(page.locator(".bubble-assistant")).toContainText("Welcome to Payline AI Advisor");
  });

  test("sends message and renders user bubble", async ({ page }) => {
    const input = page.locator("input[placeholder*='Describe what you need']");
    await input.fill("Need 300M, car loan, 20M income");
    await page.click("button:has-text('Send')");
    
    await expect(page.locator(".bubble-user")).toContainText("Need 300M, car loan, 20M income");
  });
});
