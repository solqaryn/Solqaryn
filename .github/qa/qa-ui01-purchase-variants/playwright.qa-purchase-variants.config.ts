import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-purchase-variants.qa.ts',
  globalSetup: './e2e/qa-responsive-setup.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-purchase-variants-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: true
});
