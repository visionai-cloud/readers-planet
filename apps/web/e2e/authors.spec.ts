import { expect, test } from './fixtures';
import { watchForErrors } from './errors';

// Authors A–Z and an author's page, on phones and desktop. (With a photo's stand-in, a bio and a series: show-more.spec.ts
// and the component tests; the sample authors have none.)

test('a letter’s volume jumps to its authors, and a name opens their page', async ({ page }) => {
  const errors = watchForErrors(page);
  await page.goto('/authors');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Authors A–Z');
  const letters = page.getByRole('navigation', { name: 'Jump to letter' });
  await letters.getByRole('link', { name: 'J', exact: true }).click();
  await expect(page).toHaveURL('/authors#letter-J');
  const section = page.getByRole('region', { name: 'J', exact: true });
  await expect(section.getByRole('heading', { name: 'J', exact: true })).toBeInViewport();

  await section.getByRole('link', { name: 'James Clear 2 books' }).click();
  await expect(page).toHaveURL('/authors/james-clear');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('James Clear');
  // Nothing written about them yet: no empty heading.
  await expect(page.getByRole('heading', { name: 'About the author' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('every letter with authors has a volume, and every volume leads somewhere', async ({ page }) => {
  await page.goto('/authors');
  const targets = await page
    .getByRole('navigation', { name: 'Jump to letter' })
    .getByRole('link')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href')!.slice(1)));
  const sections = await page.locator('section[id^="letter-"]').evaluateAll((list) => list.map((s) => s.id));
  expect(targets).toEqual(sections);
  expect(targets.length).toBeGreaterThan(1);
});

for (const path of ['/authors', '/authors/james-clear', '/delivery', '/request-a-book']) {
  test(`${path} never scrolls sideways, from a small phone up`, async ({ page }) => {
    for (const width of [320, 390, 700, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `${width}px`).toBeLessThanOrEqual(0);
    }
  });
}
