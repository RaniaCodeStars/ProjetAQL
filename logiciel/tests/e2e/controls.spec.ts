import { expect, type Page, test } from '@playwright/test';
import { type App, launch } from './launch';

let running: App;
test.beforeEach(async () => {
  running = await launch();
});
test.afterEach(async () => {
  expect(running.errors).toEqual([]);
  await running.app.close();
});

/** Clicks a button on the 3D control panel. */
async function press3d(page: Page, id: string): Promise<void> {
  const point = await page.evaluate((name) => {
    const hook = window as unknown as { buttonPosition: (id: string) => { x: number; y: number } | null };
    return hook.buttonPosition(name);
  }, id);
  if (!point) throw new Error(`No 3D button ${id}`);
  await page.mouse.click(point.x, point.y);
}

async function setSlider(page: Page, id: string, value: number): Promise<void> {
  await page.getByTestId(id).fill(String(value));
}

test('[REQ-33] [REQ-09] the 3D panel and the side panel drive the same cooker', async () => {
  const { page } = running;
  await expect(page.getByTestId('state')).toHaveText('Hors tension');
  await expect(page.getByTestId('start')).toBeDisabled();
  await page.getByTestId('plug').click();
  await expect(page.getByTestId('state')).toHaveText('En attente');

  await press3d(page, 'nextMode');
  await expect(page.getByTestId('mode-slow')).toHaveAttribute('aria-pressed', 'true');
  await press3d(page, 'toggleSoak');
  await expect(page.getByTestId('soak')).toHaveAttribute('aria-pressed', 'true');
  await press3d(page, 'toggleKeepWarm');
  await expect(page.getByTestId('keep-warm')).toHaveAttribute('aria-pressed', 'true');
  await press3d(page, 'start');
  await expect(page.getByTestId('state')).toHaveText('Trempage');
  await press3d(page, 'cancel');
  await expect(page.getByTestId('state')).toHaveText('En attente');

  await page.getByTestId('mode-fast').click();
  await page.getByTestId('soak').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('state')).toHaveText('Cuisson');
  await page.getByTestId('cancel').click();
  await page.getByTestId('plug').click();
  await expect(page.getByTestId('state')).toHaveText('Hors tension');
});

test('[REQ-34] [REQ-31] [REQ-10] load, ambient, lid and pot controls', async () => {
  const { page } = running;
  await setSlider(page, 'rice', 200);
  await setSlider(page, 'water', 600);
  await setSlider(page, 'ambient', 30);
  await expect(page.locator('output[for=rice]')).toHaveText('200 g');
  await expect(page.locator('output[for=water]')).toHaveText('600 mL');
  await expect(page.locator('output[for=ambient]')).toHaveText('30 °C');
  await page.getByTestId('refill').click();
  await expect(page.locator('output[for=water]')).toHaveText('340 mL');

  await page.getByTestId('lid').click();
  await expect(page.getByTestId('lid')).toHaveText('Fermer couvercle');
  await page.getByTestId('pot').click();
  await expect(page.getByTestId('sensors')).toContainText('absente');
  await page.getByTestId('plug').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('banner')).toContainText('marmite absente');
  await expect(page.getByTestId('state')).toHaveText('En attente');
});

test('[REQ-29] [REQ-34] [REQ-36] full cycle at 100x, then automatic keep-warm', async () => {
  const { page } = running;
  await page.getByTestId('plug').click();
  await page.getByTestId('mode-fast').click();
  await page.getByTestId('keep-warm').click();
  await setSlider(page, 'speed', 100);
  await page.getByTestId('start').click();
  await expect(page.getByTestId('phase')).toHaveText('ébullition', { timeout: 20_000 });
  await expect(page.getByTestId('rice')).toBeDisabled();
  await expect(page.getByTestId('state')).toHaveText('Maintien au chaud', { timeout: 40_000 });
  await expect(page.getByTestId('log')).toContainText('Cuisson terminée, signal sonore');
  await expect(page.getByTestId('remaining')).toHaveText(/^3:\d\d:\d\d$/);
});
