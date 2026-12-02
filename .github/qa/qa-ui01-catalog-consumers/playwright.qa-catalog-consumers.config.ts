import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-catalog-consumers.qa.ts',
  globalSetup: './e2e/qa-responsive-setup.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-catalog-consumers-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: true
});
