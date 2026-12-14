import { defineConfig } from '@playwright/test';
if (process.env['CI'] !== 'true' || process.env['C0203_API_URL'] !== 'http://127.0.0.1:5005')
  throw new Error('C0203_REQUIRES_ISOLATED_REAL_API');
export default defineConfig({ testDir:'./e2e',testMatch:'c02-03-m04-03-real.e2e.ts',timeout:120000,expect:{timeout:20000},workers:1,retries:0,forbidOnly:true,reporter:[['list'],['junit',{outputFile:'test-results/c0203-m0403.xml'}]],use:{baseURL:'http://127.0.0.1:4200',trace:'off',screenshot:'only-on-failure'} });
