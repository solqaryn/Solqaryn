import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-priority54.qa.ts',
  globalSetup: './e2e/qa-priority54-setup.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-priority54-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: true
});
