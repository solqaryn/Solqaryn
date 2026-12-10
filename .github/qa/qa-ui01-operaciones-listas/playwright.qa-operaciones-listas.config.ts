import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-operaciones-listas.qa.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-operaciones-listas-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false
});
