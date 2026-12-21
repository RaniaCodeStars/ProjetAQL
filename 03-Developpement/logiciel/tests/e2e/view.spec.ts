import { expect, test } from '@playwright/test';
import { type App, launch } from './launch';

let running: App;
test.beforeEach(async () => {
  running = await launch();
});
test.afterEach(async () => {
  await running.app.close();
});

test('[REQ-30] renders the cooker, and dragging and zooming move the camera', async () => {
  const { page, errors } = running;
  const canvas = page.locator('#scene canvas');
  await page.waitForTimeout(800);
  const box = await canvas.boundingBox();
  if (!box) throw new Error('No canvas');
  const first = await canvas.screenshot();

  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.9;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 200, y - 60, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  const orbited = await canvas.screenshot();
  expect(orbited.equals(first)).toBe(false);

  await page.mouse.wheel(0, -600);
  await page.waitForTimeout(800);
  expect((await canvas.screenshot()).equals(orbited)).toBe(false);
  expect(errors).toEqual([]);
});

test('[REQ-21] keeps no data: in-memory session and empty storage', async () => {
  const { app, page } = running;
  const persistent = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.session.isPersistent(),
  );
  expect(persistent).toBe(false);
  const stored = await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length);
  expect(stored).toBe(0);
});
