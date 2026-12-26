import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Cooking and buying (Phase 15, boards 175–176; Nova, 25 December; 1.10.0-alpha.74), in the production build: a
 * food's How you cook it and Buying it, your way kept, a stack item's Buying it, Home › Nutrition's three cards and
 * Organic or not. Each number the same wherever it shows.
 */
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).include('main').analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

test('chicken breast: your way starts as the workbook’s, a pick changes the day’s amounts and stays', async ({ page }) => {
  await page.goto('/#/library/ingredient/I128');
  const card = page.getByTestId('cooking');
  await expect(card).toBeVisible();
  // under the header, before the evidence
  const yCook = (await card.boundingBox())!.y;
  expect(yCook).toBeLessThan((await page.getByTestId('ledger').boundingBox())!.y);
  const ways = page.getByTestId('cooking-ways').getByRole('radio');
  await expect(ways).toHaveText(['Poached, boiled or steamed', 'Roasted in the oven', 'Grilled or broiled', 'Pan-fried', 'Breaded and deep-fried']);
  await expect(page.getByRole('radio', { name: 'Poached, boiled or steamed' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('cooking-bar')).toHaveText([/Poached, boiled or steamed\s*1\.0×/, /Roasted in the oven\s*5\.3×/, /Grilled or broiled\s*4\.8×/, /Pan-fried\s*4\.4×/, /Breaded and deep-fried\s*8\.8×/]);
  await expect(page.getByTestId('day-protein')).toHaveText(/43\s*g protein/);
  await expect(page.getByTestId('cooking-way')).toContainText('Best choice, breast in plain water or steam.');
  await expect(card).not.toContainText('(P32)');
  expect(await serious(page)).toEqual([]);

  await page.getByRole('radio', { name: 'Grilled or broiled' }).click();
  await expect(page.getByRole('radio', { name: 'Grilled or broiled' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('day-protein')).toHaveText(/46\s*g protein/);
  await expect(card).toContainText('A day’s 150 g, grilled or broiled');
  await expect(page.getByTestId('cooking-way')).toContainText('Marinate first, turn often');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Grilled or broiled' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('day-protein')).toHaveText(/46\s*g protein/);

  // Buying it, then the link to Organic or not
  const buy = page.getByTestId('buying');
  await expect(page.getByTestId('buying-priority')).toHaveText('Medium priority');
  await expect(buy).toContainText('Cook to 74 °C; do not wash raw poultry');
  await expect(buy.getByRole('link', { name: /Commission Regulation \(EU\) 2023\/915/ })).toHaveAttribute('href', /eur-lex\.europa\.eu/);
  await page.getByTestId('organic-link').click();
  await expect(page).toHaveURL(/#\/today\/organic$/);
  await expect(page.getByTestId('organic-summary').locator('h3')).toHaveText(['What is well shown', 'What is not shown', 'Where it is worth the money', 'Where it does not help', 'Never a reason to eat less', 'Glycation']);
  await expect(page.getByTestId('organic-top').locator('.ck-li')).toHaveCount(12);
  await expect(page.getByTestId('organic-page')).not.toContainText(/\(P\d+/);
  expect(await serious(page)).toEqual([]);
});

test('a supplement has Buying it and no cooking; a stack item’s page has the same card', async ({ page }) => {
  await page.goto('/#/library/ingredient/I06');
  await expect(page.getByTestId('buying-priority')).toHaveText('High priority');
  await expect(page.getByTestId('cooking')).toHaveCount(0);
  await expect(page.getByTestId('organic-link')).toHaveCount(0);
  const buy = await page.getByTestId('buying-buy').innerText();
  await page.goto('/#/stack/change/I06');
  await expect(page.getByTestId('buying-buy')).toHaveText(buy);
  await expect(page.getByTestId('buying-priority')).toHaveText('High priority');
  expect(await serious(page)).toEqual([]);
});

test('Home › Nutrition: buying your stack, cooking and organic or not', async ({ page }) => {
  await page.goto('/#/today/group/nutrition');
  await expect(page.locator('.group__note')).toHaveText('Your stack, its dose windows and upper limits, your usual diet, and how you buy and cook');
  // the first start's stack: full, with the NSF gate on (21 items)
  await expect(page.getByTestId('buying-stack-sum')).toHaveText('5 of your 21 items have a high sourcing priority, 7 medium');
  await expect(page.getByTestId('buying-stack-I06')).toContainText('IFOS-tested or equivalent');
  await expect(page.getByTestId('cooking-spread').locator('.ck-li')).toHaveText([/Eggs \(whole\)\s*Boiled or poached is lowest\s*up to 31×/, /Tuna/, /Chicken breast/, /Soybeans and soy foods/, /Salmon/]);
  await expect(page.getByTestId('organic-card')).toContainText('strawberries, grapes, apples, spinach, kale, peppers, oats');
  expect(await serious(page)).toEqual([]);
  // with the gate off, the count follows the Builder's
  await page.goto('/#/stack/builder');
  await page.getByTestId('gate').click();
  await expect(page.getByTestId('stack-count')).toContainText('25 items');
  await page.goto('/#/today/group/nutrition');
  await expect(page.getByTestId('buying-stack-sum')).toHaveText('5 of your 25 items have a high sourcing priority, 8 medium');
  await page.getByTestId('cooking-spread-I128').click();
  await expect(page).toHaveURL(/#\/library\/ingredient\/I128$/);
  await expect(page.getByTestId('cooking')).toBeVisible();
});
