import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-invoice-view.qa.ts',
  grep: /invoice ownership and reader authorization residual$/,
  reporter: [['list'],['junit',{outputFile:'test-results/qa-invoice-view-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false,
  use: { ...original.use, actionTimeout: 15000, navigationTimeout: 30000 }
});
