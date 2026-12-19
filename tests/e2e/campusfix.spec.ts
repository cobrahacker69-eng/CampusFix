import { expect, test } from "@playwright/test";

test.describe("CampusFix public & route-protection journeys", () => {
  test("public welcome page loads above-the-fold auth panel without console errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/", { waitUntil: "networkidle" });

    await expect(
      page.getByRole("heading", { name: /Infrastructure accountability/i })
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: /Sign in to CampusFix/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Create Account" })).toBeVisible();

    // Verify 4 role tabs & form switch to Request Access for privileged roles
    for (const roleTab of ["Student", "Administrator", "Technician", "Faculty"]) {
      await expect(page.getByRole("tab", { name: roleTab })).toBeVisible();
    }
    await page.getByRole("tab", { name: "Administrator" }).click();
    await expect(page.getByRole("tab", { name: "Owner Sign In" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Request Access" })).toHaveCount(0);
    await page.getByRole("tab", { name: "Technician" }).click();
    await expect(page.getByRole("tab", { name: "Request Access" })).toBeVisible();
    await page.getByRole("tab", { name: "Student" }).click();

    // Switch to Create Account tab and check validation
    await page.getByRole("tab", { name: "Create Account" }).click();
    await expect(page.getByRole("button", { name: /Create Student Account/i })).toBeVisible();
    await page.getByRole("button", { name: /Create Student Account/i }).click();
    await expect(page.getByText(/Full name must be at least 2 characters/i)).toBeVisible();

    // Check FAQ interaction
    await page.getByRole("button", { name: /Is CampusFix an emergency dispatch service/i }).click();
    await expect(page.getByText(/not continuously monitored emergency dispatch/i)).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test("unauthenticated visitors are redirected from protected & QR routes to login", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);

    const qrToken = "90000000-0000-4000-8000-000000000001";
    await page.goto(`/report/qr/${qrToken}`);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=%2Freport%2Fqr%2F${qrToken}`));
  });

  test("privacy and terms pages render real implementation details", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: /CampusFix Privacy Policy/i })).toBeVisible();
    await expect(page.getByText(/Supabase Auth/i)).toBeVisible();

    await page.goto("/terms");
    await expect(page.getByRole("heading", { name: /CampusFix Terms of Use/i })).toBeVisible();
  });

  test("mobile viewport renders cleanly without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    expect(hasHorizontalScroll).toBe(false);
  });
});
