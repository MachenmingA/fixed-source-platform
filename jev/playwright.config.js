import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:5178',
  },
  webServer: {
    command: 'node server.js',
    url: 'http://127.0.0.1:5178/api/health',
    reuseExistingServer: true,
    timeout: 15000,
  },
});
