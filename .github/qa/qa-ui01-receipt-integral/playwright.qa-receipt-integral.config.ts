import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-receipt-integral.qa.ts',
  globalSetup: './e2e/qa-receipt-setup.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-receipt-integral-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false
});
