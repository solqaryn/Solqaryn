import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-sales-lists.qa.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-sales-lists-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false
});
