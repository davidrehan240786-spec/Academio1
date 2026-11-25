import { test, expect } from '@playwright/test';

test.describe('Academio Role-Based Access Control', () => {
  test('Student persona cannot access administrative or teacher management controls', async ({ page }) => {
    await page.goto('/');
    const enterAppBtn = page.getByRole('button', { name: /enter app|sign in|login/i }).first();
    await enterAppBtn.click();

    // Sign in as student
    await page.getByRole('button', { name: /student/i }).first().click();
    await page.getByRole('button', { name: /sign in|continue/i }).first().click();

    // Assert student sees student navigation
    await expect(page.getByText(/my academics|attendance/i).first()).toBeVisible();

    // Assert admin controls are absent
    await expect(page.getByText('Teacher Provisioning')).not.toBeVisible();
    await expect(page.getByText('Audit Logs')).not.toBeVisible();
    await expect(page.getByText('Global Academic Config')).not.toBeVisible();
  });

  test('Class Teacher persona accesses classroom distribution and shortage watch-list', async ({ page }) => {
    await page.goto('/');
    const enterAppBtn = page.getByRole('button', { name: /enter app|sign in|login/i }).first();
    await enterAppBtn.click();

    // Sign in as Class Teacher (Coordinator)
    await page.getByRole('button', { name: /class teacher/i }).first().click();
    await page.getByRole('button', { name: /sign in|continue/i }).first().click();

    // Confirm class teacher views
    await expect(page.getByText(/subject-wise attendance distribution/i).first()).toBeVisible();
    await expect(page.getByText(/attendance shortage watch-list/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /export excel \(vtu form a\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /print form a pdf/i })).toBeVisible();
  });

  test('Subject Teacher persona accesses course attendance register and IA marks', async ({ page }) => {
    await page.goto('/');
    const enterAppBtn = page.getByRole('button', { name: /enter app|sign in|login/i }).first();
    await enterAppBtn.click();

    // Sign in as Subject Teacher
    await page.getByRole('button', { name: /teacher/i }).first().click();
    await page.getByRole('button', { name: /sign in|continue/i }).first().click();

    // Confirm teacher views
    await expect(page.getByText(/assigned teaching courses|my classes/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /new session|record session/i }).first()).toBeVisible();
  });
});
