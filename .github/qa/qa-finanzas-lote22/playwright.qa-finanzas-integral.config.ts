import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-finanzas-integral.qa.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-finanzas-integral-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false,
  use: { ...original.use, actionTimeout: 15000, navigationTimeout: 30000 }
});
