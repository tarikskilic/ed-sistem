const { defineConfig } = require('@playwright/test');
const path = require('path');

const E2E_API_PORT = process.env.E2E_API_PORT || '5099';
const E2E_API_URL = `http://127.0.0.1:${E2E_API_PORT}`;

module.exports = defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : Number(process.env.PW_WORKERS) || 2,
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: 'rm -f e2e-test.db && npm run dev',
      cwd: './server',
      url: `${E2E_API_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        PORT: E2E_API_PORT,
        LOG_LEVEL: 'quiet',
        E2E_MODE: '1',
        SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || 'e2e-test-pass',
        DB_PATH: path.join(__dirname, 'server', 'e2e-test.db'),
      },
    },
    {
      command: 'npm start',
      cwd: './client',
      url: 'http://127.0.0.1:3000',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        ...process.env,
        BROWSER: 'none',
        REACT_APP_API_URL: `${E2E_API_URL}/api`,
      },
    },
  ],
});
