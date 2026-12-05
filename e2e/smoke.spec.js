const { test, expect } = require('@playwright/test');

test.describe('ED Sistem smoke', () => {
  test('login sayfası yüklenir', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByPlaceholder('kullanici_adi')).toBeVisible();
    await expect(page.getByRole('button', { name: /giriş/i })).toBeVisible();
  });

  test('başvuru sayfası yüklenir', async ({ page }) => {
    await page.goto('/basvuru');
    await expect(page.getByRole('heading', { name: /başvuru/i })).toBeVisible();
  });

  test('health API yanıt verir', async ({ request }) => {
    const apiPort = process.env.E2E_API_PORT || '5099';
    const response = await request.get(`http://127.0.0.1:${apiPort}/api/health`);
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('ok');
  });
});
