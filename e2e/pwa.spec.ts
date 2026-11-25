import { test, expect } from '@playwright/test';

test.describe('Academio Progressive Web App & Offline Shell', () => {
  test('PWA manifest should be reachable and contain valid metadata', async ({ request }) => {
    const response = await request.get('/manifest.webmanifest');
    expect(response.status()).toBe(200);

    const manifest = await response.json();
    expect(manifest.name).toBe('Academio — Academic Hub');
    expect(manifest.short_name).toBe('Academio');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons).toBeDefined();
    expect(manifest.icons.length).toBeGreaterThan(0);
  });

  test('Service worker should be registered and accessible', async ({ request }) => {
    const swResponse = await request.get('/sw.js');
    expect(swResponse.status()).toBe(200);
    const swContent = await swResponse.text();
    expect(swContent).toContain('academio-pwa');
    expect(swContent).toContain('EXCLUDED_PATTERNS');
    expect(swContent).toContain('/auth/v1/');
  });

  test('Mobile viewport should fit comfortably without horizontal overflow', async ({ page }) => {
    // Set viewport to mobile standard (iPhone 14)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const enterAppBtn = page.getByRole('button', { name: /enter app|sign in|login/i }).first();
    await enterAppBtn.click();

    await page.getByRole('button', { name: /student/i }).first().click();
    await page.getByRole('button', { name: /sign in|continue/i }).first().click();

    // Check that horizontal scrolling does not occur on body
    const bodyScrollWidth = await page.evaluate(() => document.body.scrollWidth);
    const viewportWidth = await page.evaluate(() => window.innerWidth);
    expect(bodyScrollWidth).toBeLessThanOrEqual(viewportWidth + 2); // small 2px tolerance for subpixel rendering
  });
});
