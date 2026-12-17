import { defineConfig } from '@playwright/test';
import local from './playwright.qa-responsive.config';

export default defineConfig(local, {
  testMatch: 'qa-ui02-foco-fiscal-local.spec.ts',
  timeout: 75_000
});
