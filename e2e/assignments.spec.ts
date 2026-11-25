import { test, expect } from '@playwright/test';

test.describe('Academio Persistent Assignments & Deadlines', () => {
  test('Student can view assignments and filter by submission status', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /enter app|sign in|login/i }).first().click();
    await page.getByRole('button', { name: /student/i }).first().click();
    await page.getByRole('button', { name: /sign in|continue/i }).first().click();

    // Switch to Assignments tab
    const assignmentsTabBtn = page.getByRole('button', { name: /assignments & deadlines/i });
    await assignmentsTabBtn.click();

    // Check filter buttons
    await expect(page.getByRole('button', { name: /filter by status:/i }).or(page.getByText(/filter by status:/i))).toBeVisible();
    await expect(page.getByRole('button', { name: /^all$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^pending$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^submitted$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^graded$/i })).toBeVisible();
  });
});
