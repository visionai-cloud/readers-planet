import type { PublicReview, WorkReviews } from '@rp/shared/reviews';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ReviewCard } from './review-card';
import { ReviewForm } from './review-form';
import { ReviewsSection } from './reviews-section';

// Pictures imported by path have no size here.
vi.mock('next/image', () => ({ default: () => null }));

const REVIEW: PublicReview = {
  id: 'r1',
  rating: 4,
  title: 'Practical',
  body: 'Short chapters.\n\nClear examples.',
  name: 'Ayesha',
  city: 'Lahore',
  edition: { format: 'PAPERBACK', languageCode: 'en' },
  date: '2026-12-06',
  reply: null,
};
const card = (over: Partial<PublicReview> = {}) => renderToStaticMarkup(<ReviewCard review={{ ...REVIEW, ...over }} />);
const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('ReviewCard', () => {
  it('says the rating in words, who wrote it, that they bought it, the edition and the day', () => {
    const html = card();
    expect(words(html)).toContain('4 out of 5 stars Practical Short chapters. Clear examples. Ayesha, Lahore');
    expect(words(html)).toContain('Paperback, English, 6 Dec 2026');
    expect(words(html)).toContain('Verified buyer');
    // The drawn stars are only a picture of it: four of five filled.
    expect(html).toMatch(/<span aria-hidden="true"[^>]*><span style="width:80%"><\/span><\/span>/);
  });
  it('leaves out a title, words and a reply that aren’t there', () => {
    const html = card({ title: null, body: null });
    expect(html).not.toContain('<h3');
    expect(words(html)).not.toContain('Reply from Readers Planet');
    expect(words(card({ reply: 'Thank you.' }))).toContain('Reply from Readers Planet Thank you.');
  });
  it('sets Urdu words right to left', () => {
    expect(card({ title: 'میری پسندیدہ کتاب' })).toMatch(/<h3[^>]*lang="ur" dir="rtl"/);
    expect(card()).not.toContain('dir="rtl"');
  });
  it('shows what a customer typed as text, never as markup', () => {
    expect(card({ body: '<img src=x onerror=alert(1)>' })).not.toContain('<img');
  });
});

describe('ReviewsSection (the book page)', () => {
  const reviews = (n: number): WorkReviews => ({
    summary: { count: n, average: n ? 4 : null, stars: [0, n, 0, 0, 0] },
    items: Array.from({ length: Math.min(n, 10) }, (_, i) => ({ ...REVIEW, id: `r${i}` })),
    sort: 'newest',
    page: 1,
    pageCount: 1,
  });
  const section = (n: number) => renderToStaticMarkup(<ReviewsSection slug="dune" reviews={reviews(n)} />);
  it('hangs the newest three, and links to the rest only when there are more', () => {
    expect(section(2).match(/<article/g)).toHaveLength(2);
    expect(section(2)).not.toContain('Read all');
    expect(section(7).match(/<article/g)).toHaveLength(3);
    expect(words(section(7))).toContain('Read all 7 reviews');
  });
  it('says so when there are none, and invents none', () => {
    expect(words(section(0))).toContain('No reviews here yet');
    expect(section(0)).not.toContain('<article');
  });
});

describe('ReviewForm', () => {
  it('shows the card it makes, hidden from screen readers, with the first name the store will show', () => {
    const html = renderToStaticMarkup(
      <ReviewForm
        slug="dune"
        title="Dune"
        name="Ayesha"
        review={{
          work: { slug: 'dune', title: 'Dune' },
          rating: 3,
          title: 'Sand',
          body: null,
          status: 'PENDING',
          date: '2026-12-06',
          reply: null,
        }}
      >
        <span>the book</span>
      </ReviewForm>,
    );
    const preview = html.slice(html.indexOf('</form>'));
    expect(preview).toMatch(/^<\/form><div aria-hidden="true"/);
    expect(words(preview)).toContain('the book Sand What you thought of the book. Ayesha Verified buyer');
    expect(preview).toContain('width:60%');
  });
});
