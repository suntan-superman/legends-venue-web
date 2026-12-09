import { test, expect } from '@playwright/test';

test('production public calendar renders and supports read-only navigation @production', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/availability', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toContainText(/Legends|Private Event Calendar/i);
  const scheduler = page.locator('.e-schedule');
  await expect(scheduler).toBeVisible();
  await expect(scheduler.locator('.e-toolbar')).toBeVisible();
  const areaFilter = page.getByLabel('Venue space');
  await expect(areaFilter).toBeVisible();
  await areaFilter.selectOption({ index: 1 });
  await scheduler.getByRole('button', { name: 'Next' }).click();
  await scheduler.getByRole('button', { name: 'Previous' }).click();
  await scheduler.getByRole('button', { name: 'Agenda' }).click();
  await expect(scheduler.locator('.e-table-wrap.e-agenda-view')).toBeVisible();
  await expect(page.getByText(/trial version|license key/i)).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
