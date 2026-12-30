import { expect, test } from './fixtures';
import { sql } from './db';
import { watchForErrors } from './errors';

// The book on its page opens on the sample pages staff added. Books of its own, never shown before, so the store's
// minute of cache can't hide the pages; removed after. Runs with the tests that change the catalog.

const run = Date.now();
const LANGUAGES = ['en', 'ur'] as const;
const slug = (language: string) => `e2e-look-${language}-${run}`;
const SLUGS = LANGUAGES.map((l) => `'${slug(l)}'`).join(', ');

test.beforeAll(() => {
  for (const language of LANGUAGES)
    sql(`INSERT INTO "Work" (id, slug, title, "originalLanguage", "updatedAt")
           VALUES (gen_random_uuid(), '${slug(language)}', 'E2E look ${language} ${run}', '${language}', now());
         INSERT INTO "WorkCategory" ("workId", "categoryId", "isPrimary")
           SELECT w.id, c.id, true FROM "Work" w, "Category" c
           WHERE w.slug = '${slug(language)}' AND c.path = 'non-fiction/history';
         INSERT INTO "Edition" (id, "workId", "titleAsPrinted", "languageCode", format, "pricePaisa", "stockQty", "isDefault", "updatedAt")
           SELECT gen_random_uuid(), w.id, w.title, '${language}', 'PAPERBACK', 100000, 5, true, now()
           FROM "Work" w WHERE w.slug = '${slug(language)}';
         INSERT INTO "SamplePage" (id, "editionId", path, position, caption)
           SELECT gen_random_uuid(), e.id, '${slug(language)}-' || n || '.png', n, CASE WHEN n = 1 THEN 'Contents' END
           FROM "Edition" e JOIN "Work" w ON w.id = e."workId", generate_series(1, 4) n WHERE w.slug = '${slug(language)}';`);
});
test.afterAll(() => {
  sql(`DELETE FROM "SamplePage" WHERE "editionId" IN
         (SELECT e.id FROM "Edition" e JOIN "Work" w ON w.id = e."workId" WHERE w.slug IN (${SLUGS}));
       DELETE FROM "Edition" WHERE "workId" IN (SELECT id FROM "Work" WHERE slug IN (${SLUGS}));
       DELETE FROM "Work" WHERE slug IN (${SLUGS});`);
});

/** Storage is a stand-in: every sample page is this one pixel. */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

for (const [language, viewport] of [
  ['en', { width: 1280, height: 800 }],
  ['ur', { width: 390, height: 844 }],
] as const) {
  // An Urdu book is bound on the right: the left arrow key goes on, the right one back.
  const [on, back] = language === 'ur' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
  test(`the book opens and its pages turn, in the direction it is read (${language})`, async ({ page }) => {
    const errors = watchForErrors(page);
    await page.setViewportSize(viewport);
    await page.route(/\/_next\/image\?url=https%3A%2F%2Fcovers/, (route) =>
      route.fulfill({ contentType: 'image/png', body: PIXEL }),
    );
    await page.goto(`/books/${slug(language)}`);
    const link = page.getByRole('link', { name: /^Look inside\s*: 4 sample pages$/ });
    test.skip((await link.count()) === 0, 'This build has no storage for covers and pages (COVERS_BASE_URL)');

    await link.click();
    const pages = page.getByRole('group', { name: 'Pages' });
    await expect(pages).toContainText('Title page');
    await expect(pages.getByRole('button', { name: 'Next pages' })).toBeFocused();
    // The title page is the book's own: there is nothing to show larger yet.
    const larger = pages.getByRole('button', { name: 'Larger' });
    await expect(larger).toHaveAttribute('aria-disabled', 'true');
    await pages.getByRole('button', { name: 'Next pages' }).click();
    await expect(pages).toContainText('Contents, page 1 of 4');
    await page.keyboard.press(on);
    await expect(pages).toContainText('Pages 2 and 3 of 4');
    await page.keyboard.press(back);
    await expect(pages).toContainText('Contents, page 1 of 4');

    await larger.click();
    const viewer = page.getByRole('dialog', { name: /^Look inside E2E look/ });
    await expect(viewer).toContainText('Contents, page 1 of 4');
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();

    // Escape closes the book too, once the full-size page is away; focus goes back to where it was opened.
    await expect(larger).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(pages).toHaveCount(0);
    await expect(link).toBeFocused();
    expect(errors).toEqual([]);
  });
}
