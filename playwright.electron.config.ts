import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/electron',
  testMatch: '**/*.spec.ts',
  timeout: 60_000,
  retries: 1,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    trace: 'retain-on-failure',
  },
});
