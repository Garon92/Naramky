// A page that is already open, or kept by the browser, has to move to a new version by itself.
import { test, expect, openPattern, design, pickColor } from './app.js';

const OLD = '0000000000';
const versionOf = (html) => /<meta name="version" content="([^"]+)"/.exec(html)[1];
const running = (page) => page.locator('meta[name=version]');

test('an old page whose files are gone loads the new version', async ({ page, problems }) => {
  let visits = 0;
  await page.route('**/dist/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    await route.fulfill({ response, body: visits++ ? html : html.replaceAll(versionOf(html), OLD) });
  });
  await openPattern(page, 'sitka');
  await expect(page.locator('.designer h1')).toHaveText('Krajková síťka');
  await expect(running(page)).not.toHaveAttribute('content', OLD);
  expect(problems.length, 'the old files were really missing').toBeGreaterThan(0);
  problems.length = 0;
});

test('a tab left open moves to the new version and keeps unsaved work', async ({ page }) => {
  await page.clock.install();
  let published = false;
  await page.route('**/dist/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const version = versionOf(html);
    if (!published) await page.route(`**/v/${OLD}/**`, (file) => file.continue({ url: file.request().url().replace(OLD, version) }));
    await route.fulfill({ response, body: published ? html : html.replaceAll(version, OLD) });
  });
  await openPattern(page);
  await expect(running(page)).toHaveAttribute('content', OLD);
  await pickColor(page, 'DB0727');
  const before = await design(page);
  published = true;
  await page.clock.fastForward('02:00');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(running(page)).not.toHaveAttribute('content', OLD);
  await expect(page.locator('.designer h1')).toBeVisible();
  expect(await design(page)).toEqual(before);
});
