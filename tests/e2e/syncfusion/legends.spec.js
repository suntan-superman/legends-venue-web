import { test, expect } from '@playwright/test';

const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
tomorrow.setHours(14, 0, 0, 0);
const availability = {
  id: 'pw-sfqa-legends-availability', venueAreaId: 'banquet_room', venueAreaLabel: 'Banquet Room',
  status: 'confirmed', publicTitle: 'PW-SFQA Private Event', partySize: 20,
  startTime: tomorrow.toISOString(), endTime: new Date(tomorrow.getTime() + 2 * 60 * 60 * 1000).toISOString(),
};
const areas = [
  { id: 'main_dining_room', label: 'Main Dining Room' },
  { id: 'banquet_room', label: 'Banquet Room' },
  { id: 'outdoor_patio', label: 'Outdoor Patio' },
];
let submissions = [];

async function mockVenueApi(page) {
  submissions = [];
  await page.route('https://merxus-ai-backend-215800813926.us-central1.run.app/api/public/venues/**', async (route) => {
    const headers = { 'access-control-allow-origin': 'http://127.0.0.1:4180', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/config')) {
      return route.fulfill({ headers, json: { venueAreas: areas, operatingHours: { default: { open: '09:00', close: '22:00' } } } });
    }
    if (url.pathname.endsWith('/availability')) {
      const areaId = url.searchParams.get('venueAreaId');
      const items = !areaId || areaId === availability.venueAreaId ? [availability] : [];
      return route.fulfill({ headers, json: { items } });
    }
    if (url.pathname.endsWith('/event-requests') && route.request().method() === 'POST') {
      submissions.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, headers, json: { requestId: 'pw-sfqa-event-request', status: 'requested' } });
    }
    return route.fulfill({ status: 404, headers, json: { error: 'Unexpected fixture request' } });
  });
}

test('venue availability Scheduler renders events and supports view/date/area navigation @smoke', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await mockVenueApi(page);
  await page.addInitScript((date) => { localStorage.setItem('legendsAvailabilityCalendar.selectedDate', date); localStorage.setItem('legendsAvailabilityCalendar.view', 'Week'); }, tomorrow.toISOString());
  await page.goto('/tests/e2e/syncfusion/legends-fixture.html', { waitUntil: 'domcontentloaded' });
  const scheduler = page.locator('.e-schedule');
  await expect(scheduler).toBeVisible();
  await expect(scheduler.locator('.e-appointment').filter({ hasText: 'PW-SFQA Private Event' })).toBeVisible();
  const dateRange = scheduler.locator('.e-date-range');
  const initialRange = await dateRange.innerText();
  await scheduler.getByRole('button', { name: 'Next' }).click();
  await expect(dateRange).not.toHaveText(initialRange);
  await scheduler.getByRole('button', { name: 'Previous' }).click();
  await expect(dateRange).toHaveText(initialRange);
  await scheduler.getByRole('button', { name: 'Today' }).click();
  await expect.poll(() => scheduler.evaluate(element => element.ej2_instances[0].selectedDate.toDateString()))
    .toBe(await page.evaluate(() => new Date().toDateString()));
  await scheduler.getByRole('button', { name: 'Month' }).click();
  await expect(scheduler.locator('.e-month-view')).toBeVisible();
  await scheduler.getByRole('button', { name: 'Agenda' }).click();
  await expect(scheduler.locator('.e-table-wrap.e-agenda-view')).toBeVisible();
  await page.getByLabel('Venue space').selectOption('outdoor_patio');
  await expect(scheduler.locator('.e-appointment').filter({ hasText: 'PW-SFQA Private Event' })).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test('event request DatePicker and TimePicker bind values and submit the selected schedule @smoke', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await mockVenueApi(page);
  await page.addInitScript((date) => { localStorage.setItem('legendsAvailabilityCalendar.selectedDate', date); localStorage.setItem('legendsAvailabilityCalendar.view', 'Week'); }, tomorrow.toISOString());
  await page.goto('/tests/e2e/syncfusion/legends-fixture.html', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Request Private Event' }).click();
  const dialog = page.getByRole('dialog', { name: 'Request private event' });
  await expect(dialog.getByRole('heading', { name: 'Tell us about your event' })).toBeVisible();
  const submit = dialog.getByRole('button', { name: 'Submit Event Request' });
  await expect(submit).toBeDisabled();

  const requestedDate = dialog.getByPlaceholder('Choose event date');
  await requestedDate.click();
  const datePopup = page.locator('.e-datepicker.e-popup.e-popup-open');
  await expect(datePopup).toBeVisible();
  const nextMonth = datePopup.locator('.e-next');
  await nextMonth.click();
  const dateCell = datePopup.locator('td:not(.e-disabled):not(.e-other-month) .e-day').first();
  await dateCell.click();
  await expect(requestedDate).not.toHaveValue('');
  const chosenDateDisplay = await requestedDate.inputValue();
  const [month, day, year] = chosenDateDisplay.split('/').map(Number);
  const chosenDate = [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');

  const startTime = dialog.getByPlaceholder('Choose start time');
  await startTime.fill('10:00 AM');
  await startTime.press('Enter');
  const endTime = dialog.getByPlaceholder('Choose end time');
  await endTime.fill('11:30 AM');
  await endTime.press('Enter');
  await dialog.getByLabel('Full name').fill('PW-SFQA Test Contact');
  await dialog.getByLabel('Phone').fill('(661) 555-0142');
  await dialog.getByLabel('Event type').selectOption({ label: 'Wedding' });
  await dialog.getByLabel('Venue area').selectOption('banquet_room');
  await dialog.getByLabel(/Estimated guest count/).fill('24');
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByText('Your event request has been received.')).toBeVisible();
  expect(submissions).toHaveLength(1);
  expect(submissions[0]).toMatchObject({ requestedDate: chosenDate, startTime: '10:00', endTime: '11:30', venueAreaId: 'banquet_room', estimatedGuestCount: '24', source: 'legends_website' });
  expect(pageErrors).toEqual([]);
});






