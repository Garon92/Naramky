import { PATTERNS } from '../../js/core/presets.js';
import { test, expect, openPattern, design, colors, pickColor, heart, save } from './app.js';

test('one heart can be coloured alone after all of them at once', async ({ page }) => {
  await openPattern(page);
  const [ground] = await colors(page);
  await page.getByRole('switch', { name: 'Barvit všechny motivy najednou' }).click();
  await pickColor(page, 'DB0721');
  expect(await colors(page)).toEqual([ground, 'DB0721', 'DB0721', 'DB0721', 'DB0721']);
  await heart(page, 2).click();
  await expect(heart(page, 1)).toHaveAttribute('aria-pressed', 'false');
  await pickColor(page, 'DB0727');
  expect(await colors(page)).toEqual([ground, 'DB0721', 'DB0727', 'DB0721', 'DB0721']);
});

test('a tap on the preview picks one heart, even when all of them were picked', async ({ page }) => {
  await openPattern(page);
  await page.getByRole('switch', { name: 'Barvit všechny motivy najednou' }).click();
  const spot = await page.evaluate(() => {
    const { photo } = window.naramky.designer;
    const { left, top, width, height } = photo.canvas.getBoundingClientRect();
    for (let y = 2; y < height; y += 5) {
      for (let x = 2; x < width; x += 5) {
        if (photo.pickFlat(x, y)?.slot === 3 && document.elementFromPoint(left + x, top + y) === photo.canvas) return [left + x, top + y];
      }
    }
    return null;
  });
  await page.mouse.click(...spot);
  await expect(heart(page, 3)).toHaveAttribute('aria-pressed', 'true');
  await expect(heart(page, 2)).toHaveAttribute('aria-pressed', 'false');
});

test('colours of the design and the last ones used wait above the palette', async ({ page }) => {
  await openPattern(page);
  const row = () => page.locator('.quick-row .swatch').evaluateAll((all) => all.map((s) => s.dataset.code));
  const [ground, first, second, third, fourth] = await colors(page);
  expect(await row()).toEqual([ground, first, second, third, fourth]);
  const height = () => page.locator('.quick').evaluate((node) => node.offsetHeight);
  const before = await height();
  await pickColor(page, 'DB0727');
  expect(await row()).toEqual([ground, 'DB0727', second, third, fourth, first]);
  expect(await height(), 'the palette below must not jump').toBe(before);
  await heart(page, 2).click();
  await page.locator('.quick-row [data-code="DB0727"]').click();
  expect(await colors(page)).toEqual([ground, 'DB0727', 'DB0727', third, fourth]);
  await page.reload();
  expect(await row()).toEqual([ground, 'DB0727', third, fourth, second, first]);
});

test('a step back and forward', async ({ page }) => {
  await openPattern(page);
  const before = await colors(page);
  await pickColor(page, 'DB0727');
  await page.getByRole('button', { name: /^Zpět \(/ }).click();
  expect(await colors(page)).toEqual(before);
  await page.getByRole('button', { name: /^Znovu/ }).click();
  expect((await colors(page))[1]).toBe('DB0727');
});

test('a link opens the same design for someone else', async ({ page, visitor }) => {
  await openPattern(page);
  await pickColor(page, 'DB0727');
  await page.getByRole('button', { name: 'Přidat motiv' }).click();
  await page.getByRole('button', { name: 'Upravit název návrhu' }).click();
  await page.getByLabel('Název návrhu', { exact: true }).fill('Zkušební náramek');
  await page.getByRole('button', { name: 'Sdílet návrh' }).click();
  const message = await page.getByLabel('Text zprávy').inputValue();
  expect(message).toContain('Srdíčko 1: DBS-0727 · Červená');
  await visitor.goto(message.split('\n').pop());
  await expect(visitor.locator('.designer h1')).toHaveText('Zkušební náramek');
  expect(await design(visitor)).toEqual(await design(page));
});

test('the guide says what to buy, and the list can be copied', async ({ page }) => {
  await openPattern(page);
  await page.getByRole('tab', { name: 'Návod' }).click();
  const ground = page.getByRole('row', { name: /DBS-0861/ });
  await expect(ground).toContainText('2 × 2 g');
  await page.getByLabel('Balení, Delica 15/0 (DBS)').selectOption('5');
  await expect(ground).toContainText('1 × 5 g');
  await page.getByRole('button', { name: 'Zkopírovat nákup' }).click();
  expect(await page.evaluate(() => window.copied)).toContain('\nDBS-0861 · Matná nebeská: 1 × 5 g (970 ks)\n');
  await page.reload();
  await page.getByRole('tab', { name: 'Návod' }).click();
  await expect(ground).toContainText('1 × 5 g');
});

test('unsaved work is still there after closing the page', async ({ page }) => {
  await openPattern(page);
  await save(page);
  await pickColor(page, 'DB0727');
  const before = await design(page);
  await page.reload();
  expect(await design(page)).toEqual(before);
  await expect(page.locator('#design-actions .save')).toHaveAccessibleName('Uložit');
});

test('every pattern opens with its guide and fits the screen', async ({ page }) => {
  await openPattern(page);
  await page.getByRole('tab', { name: 'Návod' }).click();
  for (const { id, name } of PATTERNS) {
    await page.evaluate((code) => { window.location.hash = `#/n/${code}`; }, id);
    await expect(page.locator('.designer h1')).toHaveText(name);
    const { rows, sticksOut } = await page.evaluate(() => ({
      rows: document.querySelectorAll('.mat-table tbody tr').length,
      sticksOut: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(rows, `${id}: materials`).toBeGreaterThan(1);
    expect(sticksOut, `${id}: wider than the screen`).toBeLessThanOrEqual(0);
  }
});

test.describe('3D', () => {
  test.use({ webgl: true });
  test('the preview renders a photo of the beads', async ({ page }, { project }) => {
    test.skip(project.name === 'phone', 'one browser is enough');
    test.slow();
    await openPattern(page);
    const blue = await page.evaluate(async () => {
      const { photo } = window.naramky.designer;
      const bitmap = await createImageBitmap(await photo.photoBlob(640, 4));
      if (!photo.stage) throw new Error('3D did not start');
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 2] > data[i] + 40) count++;
      return count / (data.length / 4);
    });
    expect(blue, 'the band is blue and fills a good part of the photo').toBeGreaterThan(0.15);
  });
});
