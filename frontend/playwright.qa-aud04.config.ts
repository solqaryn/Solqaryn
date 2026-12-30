import { defineConfig } from '@playwright/test';
const baseURL='http://127.0.0.1:4200';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PLAYWRIGHT_TEST_BASE_URL!==baseURL)throw Error('AUD04 sólo QA local en CI');
export default defineConfig({
 testDir:'./e2e',testMatch:'qa-aud04-residual.qa.ts',timeout:240000,expect:{timeout:12000},
 fullyParallel:true,forbidOnly:true,retries:0,workers:2,
 outputDir:'test-results/aud04',preserveOutput:'always',
 reporter:[['list'],['junit',{outputFile:'test-results/aud04-junit.xml'}]],
 use:{baseURL,trace:'off',video:'off',screenshot:'only-on-failure',launchOptions:process.env.QA_AUD04_CHROME?{executablePath:process.env.QA_AUD04_CHROME}:undefined}
});
