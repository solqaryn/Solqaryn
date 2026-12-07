import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';

export default defineConfig({
  ...original,
  testMatch: 'qa-five-integral.qa.ts',
  globalSetup: './e2e/qa-five-integral-setup.ts',
  reporter: [
    ['list'],
    ['junit', { outputFile: 'test-results/qa-five-integral-results.xml' }]
  ],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false,
  workers: 1
});
