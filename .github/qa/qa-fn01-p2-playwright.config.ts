import {defineConfig} from '@playwright/test';
import {readFileSync} from 'node:fs';
export default defineConfig({
  testDir:'./e2e', testMatch:'qa-fn01-p2-recepcion-navegador.spec.ts', timeout:65000,
  workers:1, retries:0,
  reporter:[['line'],['junit',{outputFile:'test-results/qa-fn01-p2.xml'}]],
  use:{baseURL:'http://127.0.0.1:4200',extraHTTPHeaders:{'X-Empresa-Id':String(
      JSON.parse(readFileSync(process.env.FN01_P2_FIXTURES!, 'utf8')).empresa
    )}, browserName:'chromium', trace:'off'}
});
