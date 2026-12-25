import { defineConfig } from '@playwright/test';

// One worker: each test opens a real window.
export default defineConfig({ testDir: 'tests/e2e', workers: 1, timeout: 60_000, reporter: 'list' });
