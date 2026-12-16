import original from './playwright.qa-responsive.config';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  ...original,
  testMatch:'qa-venta56.qa.ts',
  globalSetup:'./e2e/qa-venta56-setup.ts',
  reporter:[['list'],['junit',{outputFile:'test-results/qa-venta56-results.xml'}]],
  retries:0,forbidOnly:true,fullyParallel:false,workers:1
});
