import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { launch } from './launch';

test('[REQ-22] [REQ-24] the packaged Windows app is version 1.0.0 and runs', async () => {
  test.skip(!process.env['CUISEUR_EXE'], 'Run with npm run test:package, after npm run dist');
  const installer = path.resolve(import.meta.dirname, '../../release/Cuiseur-de-riz-Setup-1.0.0.exe');
  expect(existsSync(installer)).toBe(true);

  const { app, page, errors } = await launch();
  const info = await app.evaluate(({ app: a }) => ({ version: a.getVersion(), packaged: a.isPackaged }));
  expect(info).toEqual({ version: '1.0.0', packaged: true });
  await page.getByTestId('plug').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('state')).toHaveText('Cuisson');
  expect(errors).toEqual([]);
  await app.close();
});
