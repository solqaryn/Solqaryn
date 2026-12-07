import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-first-five.qa.ts',
  globalSetup: './e2e/qa-responsive-setup.ts',
  reporter: [['list'], ['junit', { outputFile: 'test-results/qa-first-five-results.xml' }]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false
});
