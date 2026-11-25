import { test, expect } from '@playwright/test';

test.describe('Academio Attendance Intelligence & VTU Form A Exporter', () => {
  test('Class Teacher can inspect shortage alerts and trigger VTU Form A export', async ({ page }) => {
    await page.goto('/');
    const enterAppBtn = page.getByRole('button', { name: /enter app|sign in|login/i }).first();
    await enterAppBtn.click();

    // Sign in as Class Teacher
    await page.getByRole('button', { name: /class teacher/i }).first().click();
    await page.getByRole('button', { name: /sign in|continue/i }).first().click();

    // Verify Automated Attendance Intelligence cards
    await expect(page.getByText(/enrolled students/i).first()).toBeVisible();
    await expect(page.getByText(/warning shortage/i).first()).toBeVisible();
    await expect(page.getByText(/critical shortage/i).first()).toBeVisible();

    // Verify VTU Form A actions
    const exportExcelBtn = page.getByRole('button', { name: /export excel \(vtu form a\)/i });
    await expect(exportExcelBtn).toBeVisible();

    const printPdfBtn = page.getByRole('button', { name: /print form a pdf/i });
    await expect(printPdfBtn).toBeVisible();
  });

  test('Student can view individual cumulative attendance ledger and subject cards', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /enter app|sign in|login/i }).first().click();
    await page.getByRole('button', { name: /student/i }).first().click();
    await page.getByRole('button', { name: /sign in|continue/i }).first().click();

    // Check attendance cards
    await expect(page.getByText(/cumulative attendance record/i).first()).toBeVisible();
    await expect(page.getByText(/vtu regulations mandate minimum 75%/i).first()).toBeVisible();
  });
});
