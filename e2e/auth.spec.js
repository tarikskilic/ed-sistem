const { test, expect } = require('@playwright/test');

const E2E_PASS = process.env.SEED_ADMIN_PASSWORD || 'e2e-test-pass';

test.describe('ED Sistem auth', () => {
  test('admin giriş yapınca panele yönlendirir', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('kullanici_adi').fill('admin');
    await page.getByPlaceholder('••••••••').fill(E2E_PASS);
    await page.getByRole('button', { name: /giriş yap/i }).click();
    await expect(page).toHaveURL(/\/panel/, { timeout: 15_000 });
    await expect(page.getByText(/Hoş geldin/i)).toBeVisible();
  });

  test('yanlış şifre hata gösterir', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('kullanici_adi').fill('admin');
    await page.getByPlaceholder('••••••••').fill('yanlis-sifre');
    await page.getByRole('button', { name: /giriş yap/i }).click();
    await expect(page.getByText(/Giriş başarısız|Yanlış şifre|Kullanıcı adı veya şifre hatalı/i)).toBeVisible({ timeout: 10_000 });
  });
});
