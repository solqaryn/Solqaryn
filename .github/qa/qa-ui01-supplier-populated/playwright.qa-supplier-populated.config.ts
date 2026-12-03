import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-supplier-populated.qa.ts',
  globalSetup: './e2e/qa-purchase-rbac-setup.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-supplier-populated-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false
});
