import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'./e2e-auth07',workers:1,timeout:45000,use:{browserName:'chromium',trace:'retain-on-failure',screenshot:'only-on-failure'},reporter:[['list'],['junit',{outputFile:'test-results/auth07-browser.xml'}]]});
