// What the browser tests share: a page that is ready to use, and steps people do all the time.
import { test as base, expect } from '@playwright/test';

export { expect };

async function ready(page, { webgl, problems }, use) {
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (!webgl && message.text().includes('Error creating WebGL context')) return; // so it should
    problems.push(message.text());
  });
  // This script belongs to the whole domain, not to the app.
  await page.route('**/prenos.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.addInitScript((has3d) => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } });
    if (has3d) return;
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type.startsWith('webgl') ? null : getContext.call(this, type, ...rest);
    };
  }, webgl);
  await use(page);
  // The page may still be asking for something when a test ends.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
}

export const test = base.extend({
  // Most tests do without 3D. The app falls back to a flat preview and they finish in a second.
  webgl: [false, { option: true }],
  // Errors in the console fail a test, unless it empties the list itself.
  problems: async ({}, use) => {
    const problems = [];
    await use(problems);
    expect(problems, 'errors in the console').toEqual([]);
  },
  page: ({ page, webgl, problems }, use) => ready(page, { webgl, problems }, use),
  // Someone else's browser, with nothing saved in it.
  visitor: async ({ browser, webgl, problems }, use) => {
    const context = await browser.newContext();
    await ready(await context.newPage(), { webgl, problems }, use);
    await context.close();
  },
});

// Opens a pattern by its id, the way a shared link does.
export async function openPattern(page, code = 'srdce') {
  await page.goto(`./#/n/${code}`);
  await expect(page.locator('.designer h1')).toBeVisible();
}

export const design = (page) => page.evaluate(() => {
  const { name, wrist, metal, slots, parts } = window.naramky.store.design;
  return JSON.parse(JSON.stringify({ name, wrist, metal, parts, colors: slots.map((s) => s.code) }));
});
export const colors = async (page) => (await design(page)).colors;

export const pickColor = (page, code) => page.locator(`.palette:not([hidden]) [data-code="${code}"]`).click();
export const heart = (page, n) => page.getByRole('button', { name: `Srdíčko ${n}`, exact: true });
export const saveButton = (page) => page.locator('#design-actions .save');
export const goTo = (page, name) => page.getByRole('navigation').getByRole('link', { name }).click();
export const savedCards = (page) => page.locator('.mine > .grid .card');

export async function save(page, answer) {
  await saveButton(page).click();
  if (answer) await page.getByRole('dialog').getByRole('button', { name: answer }).click();
  await expect(saveButton(page)).toHaveAccessibleName('Uloženo');
}
