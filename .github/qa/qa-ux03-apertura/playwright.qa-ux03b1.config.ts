import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'qa-ux03-apertura.qa.ts', workers: 1,
  timeout: 420000, retries: 0, forbidOnly: true, fullyParallel: false,
  reporter: [['list'],['junit',{outputFile:'test-results/qa-ux03b1-results.xml'}]],
  use: { baseURL: 'http://127.0.0.1:4200', browserName: 'chromium', actionTimeout:15000, navigationTimeout:30000 }
});
