import { expect, test } from '@playwright/test';
import { type App, launch } from './launch';

let running: App;
test.beforeEach(async () => {
  running = await launch();
  const { page } = running;
  await page.getByTestId('plug').click();
  await page.getByTestId('mode-fast').click();
  await page.getByTestId('speed').fill('100');
});
test.afterEach(async () => {
  expect(running.errors).toEqual([]);
  await running.app.close();
});

test('[REQ-37] no water: dry-heating fault, then acknowledged', async () => {
  const { page } = running;
  await page.getByTestId('fault-no-water').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('state')).toHaveText('Défaut', { timeout: 20_000 });
  await expect(page.getByTestId('banner')).toContainText('Chauffe à sec');
  await expect(page.getByTestId('actuators')).toContainText('0 W');
  await page.getByTestId('cancel').click();
  await expect(page.getByTestId('state')).toHaveText('En attente');
});

test('[REQ-38] overfilled pot: boils over without a cooker fault', async () => {
  const { page } = running;
  await page.getByTestId('fault-overfill').click();
  await expect(page.getByTestId('banner')).toContainText('trop remplie');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('log')).toContainText("L'eau déborde", { timeout: 45_000 });
  await expect(page.getByTestId('state')).toHaveText('Cuisson');
});

test('[REQ-39] lid left open: still cooks', async () => {
  const { page } = running;
  await page.getByTestId('fault-lid').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('log')).toContainText('Cuisson terminée', { timeout: 45_000 });
});

test('[REQ-40] disconnected sensor: immediate fault, cleared only once repaired', async () => {
  const { page } = running;
  await page.getByTestId('start').click();
  await page.getByTestId('fault-sensor-off').click();
  await expect(page.getByTestId('state')).toHaveText('Défaut');
  await page.getByTestId('cancel').click();
  await expect(page.getByTestId('banner')).toContainText('Acquittement refusé');
  await page.getByTestId('fault-sensor-off').click();
  await page.getByTestId('cancel').click();
  await expect(page.getByTestId('state')).toHaveText('En attente');
});

test('[REQ-40] [REQ-12] stuck sensor: the hardware cut-off trips', async () => {
  const { page } = running;
  await page.getByTestId('fault-no-water').click();
  await page.getByTestId('fault-sensor-stuck').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('actuators')).toContainText('déclenchée', { timeout: 30_000 });
  await expect(page.getByTestId('actuators')).toContainText('0 W');
  await page.getByTestId('reset-cutoff').click();
  await expect(page.getByTestId('banner')).toContainText('Réarmement refusé');
});

test('[REQ-41] power cut: off, then idle with the cycle lost', async () => {
  const { page } = running;
  await page.getByTestId('start').click();
  await expect(page.getByTestId('state')).toHaveText('Cuisson');
  await page.getByTestId('fault-power').click();
  await expect(page.getByTestId('state')).toHaveText('Hors tension');
  await page.getByTestId('fault-power').click();
  await expect(page.getByTestId('state')).toHaveText('En attente');
});
