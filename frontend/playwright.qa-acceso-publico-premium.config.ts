import { defineConfig } from '@playwright/test';

// La publicación y sus operaciones se interceptan en el propio navegador.
// Sin credenciales, sin red externa y sin almacenamiento de cuentas reales.
export default defineConfig({
  testDir:'./e2e', testMatch:'qa-acceso-publico-premium.spec.ts',
  timeout:45000, expect:{timeout:10000}, forbidOnly:true, retries:0, workers:1,
  reporter:[['list'],['junit',{outputFile:'test-results/qa-acceso-publico-premium.xml'}]],
  use:{serviceWorkers:'block',trace:'retain-on-failure',screenshot:'only-on-failure'}
});
