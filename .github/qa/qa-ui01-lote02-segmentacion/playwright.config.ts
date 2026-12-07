import { defineConfig } from '@playwright/test';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PLAYWRIGHT_TEST_BASE_URL!=='http://127.0.0.1:4200')throw Error('QA aislado obligatorio');
export default defineConfig({
  testDir:'./e2e',testMatch:'qa-lote02-segmentacion.qa.ts',timeout:150000,
  expect:{timeout:15000},workers:1,retries:0,forbidOnly:true,
  use:{baseURL:'http://127.0.0.1:4200',viewport:{width:1280,height:900},acceptDownloads:true,trace:'off',screenshot:'off',video:'off'}
});
