import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-invoice-read.qa.ts',
  grep: /invoice read recovery and fail closed invalid documents$/,
  reporter: [['list'],['junit',{outputFile:'test-results/qa-invoice-read-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false,
  use: { ...original.use, actionTimeout: 15000, navigationTimeout: 30000 }
});
