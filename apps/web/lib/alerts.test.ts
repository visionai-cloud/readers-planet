import type { AccountAlert } from '@rp/shared/alerts';
import { describe, expect, it } from 'vitest';
import { alertKindLabel, alertNote, alertTitle, channelLabel, findAlert } from './alerts';

const alert = (over: Partial<AccountAlert> = {}): AccountAlert => ({
  id: 'a1',
  kind: 'BACK_IN_STOCK',
  channel: 'WHATSAPP',
  book: { slug: 'mindset', title: 'Mindset', edition: { id: 'e1', format: 'PAPERBACK', languageCode: 'en' } },
  author: null,
  belowPaisa: null,
  createdAt: '2026-12-20T10:00:00.000Z',
  notifiedAt: null,
  ...over,
});
const follow = alert({ id: 'a2', kind: 'NEW_BOOKS', book: null, author: { slug: 'umera-ahmed', name: 'Umera Ahmed' } });

describe("findAlert (is this button's alert set?)", () => {
  it("finds an edition's alert of that kind, or an author followed", () => {
    const price = alert({ id: 'a3', kind: 'PRICE_DROP', belowPaisa: 300_000 });
    const all = [alert(), price, follow];
    expect(findAlert(all, { kind: 'BACK_IN_STOCK', editionId: 'e1' })?.id).toBe('a1');
    expect(findAlert(all, { kind: 'PRICE_DROP', editionId: 'e1' })?.id).toBe('a3');
    expect(findAlert(all, { kind: 'BACK_IN_STOCK', editionId: 'e2' })).toBeUndefined();
    expect(findAlert(all, { kind: 'NEW_BOOKS', authorSlug: 'umera-ahmed' })?.id).toBe('a2');
  });

  it('counts a one-off alert already sent as not set, so it can be asked for again; following goes on', () => {
    const sent = '2026-12-22T10:00:00.000Z';
    expect(findAlert([alert({ notifiedAt: sent })], { kind: 'BACK_IN_STOCK', editionId: 'e1' })).toBeUndefined();
    expect(findAlert([{ ...follow, notifiedAt: sent }], { kind: 'NEW_BOOKS', authorSlug: 'umera-ahmed' })?.id).toBe(
      'a2',
    );
  });
});

describe('an alert in the account (design: Wishlist.dc.html)', () => {
  it("says what kind it is, what it is about, what it waits for, and how they'll hear", () => {
    expect(alertKindLabel('BACK_IN_STOCK')).toBe('Back in stock');
    expect(alertKindLabel('PRICE_DROP')).toBe('Price drop');
    expect(alertKindLabel('NEW_BOOKS')).toBe('New books');
    expect(alertTitle(alert())).toBe('Mindset, paperback');
    expect(alertTitle(follow)).toBe('Umera Ahmed');
    expect(alertNote(alert())).toBe('Out of stock. We’ll tell you when it’s back.');
    expect(alertNote(alert({ kind: 'PRICE_DROP', belowPaisa: 300_000 }))).toBe(
      'We’ll tell you if it goes below Rs 3,000.',
    );
    expect(alertNote(follow)).toBe('We’ll tell you when a new book of theirs arrives.');
    expect(alertNote(alert({ notifiedAt: '2026-12-22T10:00:00.000Z' }))).toBe('We told you on 22 Dec 2026.');
    expect(channelLabel('WHATSAPP')).toBe('By WhatsApp');
    expect(channelLabel('EMAIL')).toBe('By email');
  });
});
