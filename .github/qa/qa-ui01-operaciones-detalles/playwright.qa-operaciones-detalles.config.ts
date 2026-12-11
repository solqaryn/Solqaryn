import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-operaciones-detalles.qa.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-operaciones-detalles-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false
});
