import {expect, open, test} from './helpers';

test.beforeEach(async ({page}) => {
  await open(page);
});

test('uses the native picker and hides the original input', async ({page}) => {
  const original = page.getByTestId('controlled');
  const native = page.locator('[data-testid=controlled] ~ input.flatpickr-mobile').first();

  await expect(original).toHaveAttribute('type', 'hidden');
  await expect(native).toHaveAttribute('type', 'datetime-local');
  await expect(native).toHaveValue('2020-01-15T10:00');
});

test('passes a date picked in the native picker on, and keeps it when rendered again', async ({page}) => {
  const original = page.getByTestId('controlled');
  const native = page.locator('[data-testid=controlled] ~ input.flatpickr-mobile').first();

  await native.fill('2020-01-20T09:30');
  await native.dispatchEvent('change');
  await expect(page.locator('#meeting')).toHaveText('2020-01-20 09:30');

  await page.locator('#rerender').tap();
  await expect(page.locator('#renders')).toHaveText('1');

  await expect(original).toHaveAttribute('type', 'hidden');
  await expect(original).toHaveValue('2020-01-20 9:30 AM');
  await expect(native).toHaveValue('2020-01-20T09:30');
  await expect(page.locator('input.flatpickr-mobile')).toHaveCount(4);
});

test('shows one input per picker', async ({page}) => {
  await page.locator('#rerender').tap();
  await expect(page.locator('#renders')).toHaveText('1');

  await expect(page.locator('main input:visible')).toHaveCount(5);
});
