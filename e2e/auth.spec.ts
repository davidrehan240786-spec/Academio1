import { test, expect } from '@playwright/test';

test.describe('Academio Authentication & Demo Switcher', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('should render the landing page with title and login trigger', async ({ page }) => {
    await expect(page).toHaveTitle(/Academio/i);
    const enterAppBtn = page.getByRole('button', { name: /enter app|sign in|login/i }).first();
    await expect(enterAppBtn).toBeVisible();
  });

  test('should navigate to login page and render quick demo accounts', async ({ page }) => {
    // Open Login view
    const enterAppBtn = page.getByRole('button', { name: /enter app|sign in|login/i }).first();
    await enterAppBtn.click();

    // Verify login form is presented
    await expect(page.getByRole('heading', { name: /sign in|welcome/i }).first()).toBeVisible();

    // Verify demo persona buttons are available
    const studentDemo = page.getByText(/aditi sharma|student/i).first();
    await expect(studentDemo).toBeVisible();

    const teacherDemo = page.getByText(/prof\. ananya|teacher/i).first();
    await expect(teacherDemo).toBeVisible();

    const coordinatorDemo = page.getByText(/dr\. k\. srinivas|class teacher/i).first();
    await expect(coordinatorDemo).toBeVisible();

    const adminDemo = page.getByText(/dr\. mahesh|admin/i).first();
    await expect(adminDemo).toBeVisible();
  });

  test('should authenticate as demo student and land on student dashboard', async ({ page }) => {
    await page.goto('/');
    const enterAppBtn = page.getByRole('button', { name: /enter app|sign in|login/i }).first();
    await enterAppBtn.click();

    // Select Student Persona
    const studentBtn = page.getByRole('button', { name: /student/i }).first();
    await studentBtn.click();

    // Click Sign In
    const submitBtn = page.getByRole('button', { name: /sign in|continue/i }).first();
    await submitBtn.click();

    // Confirm Student Workspace loads
    await expect(page.getByText(/student navigation|my academics|cumulative attendance/i).first()).toBeVisible();
  });
});
