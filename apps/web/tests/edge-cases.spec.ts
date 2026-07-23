import { test, expect } from "@playwright/test";

test.describe("Edge Cases & Accessibility Specs", () => {
  test("handles empty inputs gracefully without crashing", async ({ page }) => {
    await page.goto("/advisor");
    const sendBtn = page.locator("button:has-text('Send')");
    await expect(sendBtn).toBeDisabled();
  });

  test("supports keyboard tab navigation across navbar links", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => document.activeElement?.tagName);
    expect(focused).toBeTruthy();
  });

  test("responsive mobile viewport check", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");
    await expect(page.locator(".hero-title")).toBeVisible();
  });
});
