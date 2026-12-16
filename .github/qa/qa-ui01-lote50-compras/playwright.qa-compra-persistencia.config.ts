import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-compra-persistencia.qa.ts',
  globalSetup: './e2e/qa-responsive-setup.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-compra-persistencia-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: true
});
