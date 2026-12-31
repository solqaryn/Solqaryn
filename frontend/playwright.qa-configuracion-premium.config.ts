import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir:'./e2e',testMatch:'qa-configuracion-premium.spec.ts',timeout:120000,expect:{timeout:15000},
 workers:1,retries:0,fullyParallel:false,forbidOnly:true,reporter:[['list'],['junit',{outputFile:'test-results/configuracion-premium.xml'}]],
 use:{actionTimeout:12000,baseURL:'http://127.0.0.1:4200',trace:'retain-on-failure',screenshot:'only-on-failure'},
 webServer:{command:'npm exec -- ng serve --host 127.0.0.1 --port 4200',url:'http://127.0.0.1:4200',timeout:180000,reuseExistingServer:false}
});
