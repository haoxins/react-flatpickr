import {calendar, day, expect, markInstances, open, press, test, unmarkedInstances} from './helpers';

test.beforeEach(async ({page}) => {
  await open(page);
  await markInstances(page);
});

test('creates one calendar per picker in StrictMode', async ({page}) => {
  await expect(page.locator('.flatpickr-calendar')).toHaveCount(5);
  await expect(page.getByTestId('controlled')).toHaveValue('2020-01-15 10:00 AM');
});

test('keeps the calendar open and the state current while a date and time are picked', async ({page}) => {
  const input = page.getByTestId('controlled');
  const state = page.locator('#meeting');

  await input.click();
  await day(page, 20).click();
  await expect(state).toHaveText('2020-01-20 10:00');
  await expect(calendar(page)).toBeVisible();

  await calendar(page).locator('.flatpickr-hour').fill('9');
  await page.keyboard.press('Tab');
  await calendar(page).locator('.flatpickr-minute').fill('30');
  await page.keyboard.press('Tab');
  await expect(state).toHaveText('2020-01-20 09:30');

  await calendar(page).locator('.flatpickr-am-pm').click();
  await expect(state).toHaveText('2020-01-20 21:30');
  await expect(input).toHaveValue('2020-01-20 9:30 PM');
  await expect(calendar(page)).toBeVisible();
  expect(await unmarkedInstances(page)).toBe(0);
});

test('keeps its instance and an open calendar when it renders again', async ({page}) => {
  await page.getByTestId('controlled').click();
  await expect(calendar(page)).toBeVisible();

  await press(page, '#rerender');
  await press(page, '#rerender');
  await expect(page.locator('#renders')).toHaveText('2');

  await expect(page.getByTestId('controlled')).toHaveAttribute('data-renders', '2');
  await expect(calendar(page)).toBeVisible();
  expect(await unmarkedInstances(page)).toBe(0);
});

test('empties the input when the value is cleared', async ({page}) => {
  await page.locator('#clear-meeting').click();

  await expect(page.locator('#meeting')).toHaveText('none');
  await expect(page.getByTestId('controlled')).toHaveValue('');
});

test('keeps a half-picked range through renders with a new rule function', async ({page}) => {
  await page.getByTestId('range').click();
  await expect(
    calendar(page).locator('.flatpickr-day.flatpickr-disabled:not(.prevMonthDay):not(.nextMonthDay)')
  ).toHaveCount(4);

  await day(page, 7).click();
  await expect(page.locator('#range')).toHaveText('2020-01-07');
  await press(page, '#rerender');
  await expect(page.locator('#renders')).toHaveText('1');
  await expect(calendar(page)).toBeVisible();

  await day(page, 10).click();
  await expect(page.locator('#range')).toHaveText('2020-01-07 / 2020-01-10');
  await expect(page.getByTestId('range')).toHaveValue('2020-01-07 to 2020-01-10');
  await expect(calendar(page)).toHaveCount(0);
});

test('keeps the original input hidden and current behind an alternate input', async ({page}) => {
  const original = page.locator('input[name=birthday]');
  const alternate = page.locator('input[name=birthday] + input');
  await expect(alternate).toHaveValue('February 2, 2020');

  await alternate.click();
  await day(page, 20).click();
  await page.locator('#rerender').click();
  await expect(page.locator('#renders')).toHaveText('1');

  await expect(original).toHaveAttribute('type', 'hidden');
  await expect(original).toHaveValue('2020-02-20');
  await expect(alternate).toHaveValue('February 20, 2020');
});

test('calls handlers from options before those from props', async ({page}) => {
  await page.getByTestId('events').click();
  await day(page, 5).click();
  await expect(calendar(page)).toHaveCount(0);

  expect(await page.evaluate(() => window.events)).toEqual([
    'open prop',
    // flatpickr closes the calendar before it reports the change.
    'close option',
    'change option',
    'change prop 1',
    'change prop 2'
  ]);
});

test('selects a day with the keyboard', async ({page}) => {
  const input = page.getByTestId('events');
  await input.click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  await page.keyboard.press('Enter');

  expect(focused).toMatch(/^January \d+, 2020$/);
  await expect(input).toHaveValue(/^2020-01-\d\d$/);
  expect(await page.evaluate(() => window.events)).toContain('change prop 1');
});

test('works with external elements', async ({page}) => {
  const input = page.getByTestId('wrap');
  await expect(input).toHaveValue('2020-03-03');

  await page.getByRole('button', {name: 'Toggle'}).click();
  await day(page, 9).click();
  await expect(input).toHaveValue('2020-03-09');

  await page.getByRole('button', {name: 'Clear', exact: true}).click();
  await expect(input).toHaveValue('');
});

test('removes its calendars when unmounted and creates them again when mounted', async ({page}) => {
  await page.locator('#mount').click();
  await expect(page.locator('.flatpickr-calendar')).toHaveCount(0);

  await page.locator('#mount').click();
  await expect(page.locator('.flatpickr-calendar')).toHaveCount(5);
  await expect(page.getByTestId('controlled')).toHaveValue('2020-01-15 10:00 AM');
});
