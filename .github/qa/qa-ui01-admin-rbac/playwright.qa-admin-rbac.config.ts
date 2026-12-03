import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch: 'qa-admin-rbac.qa.ts',
  globalSetup: './e2e/qa-admin-rbac-setup.ts',
  reporter: [['list'],['junit',{outputFile:'test-results/qa-admin-rbac-results.xml'}]],
  retries: 0,
  forbidOnly: true,
  fullyParallel: false
});
