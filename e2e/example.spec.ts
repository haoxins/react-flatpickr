import {calendar, expect, open, test} from './helpers';

test('the example page renders every picker and opens one', async ({page}) => {
  await open(page, '/');
  await expect(page.locator('.flatpickr-calendar')).toHaveCount(13);

  await page.locator('main input').first().click();

  await expect(calendar(page)).toBeVisible();
});
