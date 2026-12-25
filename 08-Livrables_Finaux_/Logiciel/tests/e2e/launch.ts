import path from 'node:path';
import { _electron, type ElectronApplication, type Page } from '@playwright/test';

export interface App {
  readonly app: ElectronApplication;
  readonly page: Page;
  readonly errors: string[];
}

/** Starts the built app, or the packaged one when CUISEUR_EXE is set. */
export async function launch(): Promise<App> {
  const exe = process.env['CUISEUR_EXE'];
  const env: Record<string, string> = { CUISEUR_E2E: '1' };
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) env[key] ??= value;
  }
  const app = await _electron.launch(
    exe ? { executablePath: exe, env } : { args: [path.resolve(import.meta.dirname, '../..')], env },
  );
  const page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.waitForSelector('#scene canvas');
  return { app, page, errors };
}
