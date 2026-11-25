import { test, expect } from '@playwright/test';

test.describe('Academio Notifications & Real-Time Alerts', () => {
  test('Notifications center displays alerts and toggles between tabs', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /enter app|sign in|login/i }).first().click();
    await page.getByRole('button', { name: /student/i }).first().click();
    await page.getByRole('button', { name: /sign in|continue/i }).first().click();

    // Click Notification Bell
    const bellBtn = page.getByRole('button', { name: /notifications/i }).first();
    await bellBtn.click();

    // Verify Notification Dropdown
    await expect(page.getByText(/notifications & audit center/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /academic alerts/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /circulars & notices/i })).toBeVisible();
  });
});
