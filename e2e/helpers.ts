import {test as base, expect} from '@playwright/test';
import type {Locator, Page} from '@playwright/test';

/** A test that fails when the page logs an error or a warning, or throws. */
export const test = base.extend<{problems: string[]}>({
  problems: [
    async ({page}, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));
      page.on('console', (message) => {
        const failedRequest = message.text().startsWith('Failed to load resource');
        if (['error', 'warning'].includes(message.type()) && !failedRequest) problems.push(message.text());
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    {auto: true}
  ]
});

export {expect};

export const open = async (page: Page, path = '/e2e/app/index.html') => {
  await page.goto(path);
  await page.locator('.flatpickr-input').first().waitFor({state: 'attached'});
};

/** The calendar that is open. Calendars live in the body, not next to their input. */
export const calendar = (page: Page): Locator => page.locator('.flatpickr-calendar.open');

/** A day of the month the open calendar shows. */
export const day = (page: Page, number: number): Locator =>
  calendar(page)
    .locator('.flatpickr-day:not(.prevMonthDay):not(.nextMonthDay)')
    .getByText(String(number), {exact: true});

/** Marks every flatpickr instance on the page, to tell later whether one was replaced. */
export const markInstances = (page: Page) =>
  page.evaluate(() => {
    document.querySelectorAll('.flatpickr-calendar').forEach((element) => element.setAttribute('data-marked', ''));
  });

export const unmarkedInstances = (page: Page) => page.locator('.flatpickr-calendar:not([data-marked])').count();

/** Clicks without the mouse events that make an open calendar close. */
export const press = (page: Page, selector: string) =>
  page.evaluate((target) => document.querySelector<HTMLElement>(target)?.click(), selector);
