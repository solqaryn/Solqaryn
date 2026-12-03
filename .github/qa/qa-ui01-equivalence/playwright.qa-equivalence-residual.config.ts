import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-equivalence-residual.qa.ts',
  globalSetup: './e2e/qa-responsive-setup.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-equivalence-residual-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false
});
