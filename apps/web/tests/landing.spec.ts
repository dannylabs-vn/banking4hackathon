import { test, expect } from "@playwright/test";

test.describe("Landing Page Specs", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("renders floating navigation bar with VITO brand logo", async ({ page }) => {
    const brand = page.locator(".brand-pill");
    await expect(brand).toContainText("VITO");
  });

  test("renders hero section with title and CTA buttons", async ({ page }) => {
    const title = page.locator(".hero-title");
    await expect(title).toContainText("Revolutionizing finance for a better tomorrow. Today.");
    
    const getStartedBtn = page.locator(".hero-ctas a", { hasText: "Get Started" });
    await expect(getStartedBtn).toBeVisible();
    
    const learnMoreBtn = page.locator(".hero-ctas a", { hasText: "Learn more" });
    await expect(learnMoreBtn).toBeVisible();
  });

  test("navigates to Advisor page when clicking Get Started", async ({ page }) => {
    await page.click(".hero-ctas a:has-text('Get Started')");
    await expect(page).toHaveURL(/\/advisor/);
  });

  test("renders floating dashboard stat cards", async ({ page }) => {
    const statGrid = page.locator(".stat-grid");
    await expect(statGrid).toBeVisible();
    await expect(page.locator("text=$12,480.50")).toBeVisible();
    await expect(page.locator("text=$48,320.00")).toBeVisible();
  });
});
