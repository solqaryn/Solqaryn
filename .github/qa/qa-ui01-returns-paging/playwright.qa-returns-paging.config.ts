import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-returns-paging.qa.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-returns-paging-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false
});
