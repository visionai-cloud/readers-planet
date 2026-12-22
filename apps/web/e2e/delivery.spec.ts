import { expect, test } from './fixtures';
import { watchForErrors } from './errors';

test('the delivery page, from the footer, shows the rates staff set for each zone', async ({ page, isMobile }) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Delivery and charges', exact: true }).click();
  await expect(page).toHaveURL(/\/delivery$/);
  // A clean load of the page itself (the home page's sample covers have no images in the e2e store).
  const errors = watchForErrors(page);
  await page.reload();

  await expect(page.getByRole('heading', { level: 1, name: 'Delivery' })).toBeVisible();
  if (isMobile) {
    const rates = page.getByRole('list', { name: 'Delivery rates' });
    // The sample zones (packages/db seed); other tests may add zones of their own meanwhile.
    const lahore = rates
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: 'Lahore', exact: true }) });
    await expect(lahore).toContainText(
      'Rs 150 for the first kg, Rs 50 for each kg after that. Free on orders of Rs 3,000 or more',
    );
    await expect(lahore).toContainText('Usually 1–2 days for books in stock');
    await expect(lahore).toContainText('Cash on delivery, or bank transfer');
    await expect(rates.getByRole('heading', { name: 'Everywhere else in Pakistan' })).toBeVisible();
  } else {
    // Desktop: the design's table, a row per zone, and each zone's days above it.
    const table = page.getByRole('table', { name: 'Delivery rates' });
    // "From", as the rule is: free on orders of that amount or more.
    await expect(table.getByRole('columnheader', { name: 'Free delivery from' })).toBeVisible();
    await expect(table.getByRole('row', { name: /^Lahore / })).toHaveText(/^LahoreRs 150Rs 50Rs 3,000Yes$/);
    await expect(table.getByRole('rowheader', { name: 'Everywhere else in Pakistan' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Delivery times' }).getByRole('listitem').first()).toContainText(
      /Usually \d+(–\d+)? days?for books in stock/,
    );
  }
  expect(errors).toEqual([]);
});
