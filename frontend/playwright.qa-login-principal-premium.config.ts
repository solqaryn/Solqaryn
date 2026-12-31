import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./e2e',testMatch:'qa-login-principal-premium.spec.ts',timeout:45000,expect:{timeout:10000},forbidOnly:true,retries:0,workers:1,reporter:[['list'],['junit',{outputFile:'test-results/qa-login-principal-premium.xml'}]],use:{serviceWorkers:'block',trace:'retain-on-failure',screenshot:'only-on-failure'}});
