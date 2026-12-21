import { test, expect, openPattern, design, colors, pickColor, save, saveButton, goTo, savedCards } from './app.js';

const names = (page) => savedCards(page).locator('b').allTextContents();

test('a changed saved design can become a new one, and the first stays as it was', async ({ page }) => {
  await openPattern(page);
  const original = await colors(page);
  await save(page);
  await pickColor(page, 'DB0727');
  await save(page, 'Uložit jako nový');
  await goTo(page, 'Moje návrhy');
  expect(await names(page)).toEqual(['4 srdíčka 2', '4 srdíčka']);
  await page.getByRole('button', { name: 'Otevřít 4 srdíčka', exact: true }).click();
  expect(await colors(page)).toEqual(original);

  await pickColor(page, 'DB0721');
  await save(page, 'Přepsat');
  await goTo(page, 'Moje návrhy');
  expect(await names(page)).toEqual(['4 srdíčka', '4 srdíčka 2']);
  await page.getByRole('button', { name: 'Otevřít 4 srdíčka 2', exact: true }).click();
  expect((await colors(page))[1], 'the other one is not touched').toBe('DB0727');
});

test('closing the question about saving changes nothing', async ({ page }) => {
  await openPattern(page);
  await save(page);
  await pickColor(page, 'DB0727');
  await saveButton(page).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Zrušit' }).click();
  await expect(saveButton(page)).toHaveAccessibleName('Uložit');
  await goTo(page, 'Moje návrhy');
  expect(await names(page)).toEqual(['4 srdíčka']);
});

test('saving a draft asks before it replaces the design it came from', async ({ page }) => {
  await openPattern(page);
  const original = await colors(page);
  await save(page);
  await pickColor(page, 'DB0727');
  await goTo(page, 'Vzory');
  await page.getByRole('searchbox').fill('sitka');
  await page.getByRole('button', { name: /^Krajková síťka/ }).click();
  await expect(page.locator('#toast')).toContainText('Neuložené změny najdeš');
  await goTo(page, 'Moje návrhy');
  await page.locator('.draft').getByRole('button', { name: 'Uložit' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Uložit jako nový' }).click();
  await expect(page.locator('.draft')).toHaveCount(0);
  expect(await names(page)).toEqual(['4 srdíčka 2', '4 srdíčka']);
  await page.getByRole('button', { name: 'Otevřít 4 srdíčka', exact: true }).click();
  expect(await colors(page)).toEqual(original);
});

test('two variants compare side by side, and a link lets someone else choose', async ({ page, visitor }) => {
  await openPattern(page);
  await save(page);
  await pickColor(page, 'DB0727');
  await save(page, 'Uložit jako nový');
  const second = await design(page);
  await goTo(page, 'Moje návrhy');
  await page.getByRole('button', { name: 'Porovnat varianty' }).click();
  await expect(page.getByRole('heading', { name: 'Porovnání variant' })).toBeVisible();
  await page.getByRole('button', { name: 'Poslat na výběr' }).click();
  const message = await page.getByLabel('Text zprávy').inputValue();
  expect(message).toContain('Varianta 1: 4 srdíčka 2\nVarianta 2: 4 srdíčka\n');

  await visitor.goto(message.split('\n').pop());
  await expect(visitor.locator('.variant')).toHaveCount(2);
  await visitor.getByRole('button', { name: 'Otevřít variantu 1, 4 srdíčka 2' }).click();
  await expect(visitor.locator('.designer h1')).toHaveText('4 srdíčka 2');
  expect(await design(visitor)).toEqual(second);
  await visitor.goBack();
  await expect(visitor.locator('.variant')).toHaveCount(2);

  // The sender's own variant opens as the saved design it is.
  await page.getByRole('dialog').getByRole('button', { name: 'Zavřít' }).click();
  await page.getByRole('button', { name: 'Otevřít variantu 1, 4 srdíčka 2' }).click();
  await expect(saveButton(page)).toHaveAccessibleName('Uloženo');
});

test('variants are numbered in the order they were picked', async ({ page }) => {
  await openPattern(page);
  await save(page);
  for (const code of ['DB0727', 'DB0721']) {
    await pickColor(page, code);
    await save(page, 'Uložit jako nový');
  }
  await goTo(page, 'Moje návrhy');
  await page.getByRole('button', { name: 'Porovnat varianty' }).click();
  const start = page.getByRole('button', { name: 'Porovnat', exact: true });
  await expect(start).toBeDisabled();
  await page.getByRole('button', { name: 'Otevřít 4 srdíčka', exact: true }).click();
  await page.getByRole('button', { name: 'Otevřít 4 srdíčka 3', exact: true }).click();
  await start.click();
  await expect(page.locator('.variant b')).toHaveText(['4 srdíčka', '4 srdíčka 3']);
});

test('the gallery finds a pattern without diacritics', async ({ page }) => {
  await page.goto('./#/vzory');
  await page.getByRole('searchbox').fill('sitka');
  await expect(page.locator('.gallery .card:visible')).toHaveCount(2);
  await page.getByRole('button', { name: /^Krajková síťka/ }).click();
  await expect(page.locator('.designer h1')).toHaveText('Krajková síťka');
});

test('no page is wider than the screen', async ({ page }) => {
  const fits = async (what) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), what).toBeLessThanOrEqual(0);
  await openPattern(page);
  for (const tab of ['Tvary', 'Rozložení', 'Detaily', 'Barvy']) {
    await page.getByRole('tab', { name: tab }).click();
    await fits(tab);
  }
  await page.getByRole('button', { name: /^Celý katalog/ }).click();
  await fits('the whole catalogue');
  await save(page);
  await page.goto('./#/vzory');
  await fits('patterns');
  await page.goto('./#/moje');
  await fits('my designs');
  await page.goto('./#/v/srdce.1/srdce.2/sitka.1');
  await expect(page.locator('.variant')).toHaveCount(3);
  await fits('comparing');
});
