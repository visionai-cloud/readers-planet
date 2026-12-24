import { describe, expect, it } from 'vitest';
import { planAlerts, type AuthoredBook, type OpenAlert } from '../src/alerts/alerts';

const day = (d: number) => new Date(Date.UTC(2026, 11, d, 6));
const edition = (over: Partial<NonNullable<OpenAlert['edition']>> = {}): NonNullable<OpenAlert['edition']> => ({
  id: 'e1',
  format: 'PAPERBACK',
  languageCode: 'en',
  isActive: true,
  stockQty: 0,
  pricePaisa: 150_000,
  salePricePaisa: null,
  workId: 'w1',
  work: { slug: 'mindset', title: 'Mindset' },
  ...over,
});
const alert = (over: Partial<OpenAlert> = {}): OpenAlert => ({
  id: 'a1',
  kind: 'BACK_IN_STOCK',
  channel: 'WHATSAPP',
  belowPaisa: null,
  createdAt: day(1),
  notifiedAt: null,
  user: { name: 'Ayesha Khan', phone: '+923001234567', email: 'ayesha@example.test' },
  edition: edition(),
  contributor: null,
  ...over,
});
const shown = new Set(['w1']);

describe('planAlerts (what staff send now)', () => {
  it('sends back in stock once the edition the store shows has copies again', () => {
    expect(planAlerts([alert()], shown, []).due).toBe(0);
    const plan = planAlerts([alert({ edition: edition({ stockQty: 3 }) })], shown, []);
    expect(plan).toEqual({
      groups: [
        {
          kind: 'BACK_IN_STOCK',
          book: {
            slug: 'mindset',
            title: 'Mindset',
            edition: { id: 'e1', format: 'PAPERBACK', languageCode: 'en' },
            pricePaisa: 150_000,
          },
          author: null,
          recipients: [
            {
              alertId: 'a1',
              name: 'Ayesha Khan',
              phone: '+923001234567',
              email: 'ayesha@example.test',
              channel: 'WHATSAPP',
              since: '2026-12-01',
              newBooks: [],
            },
          ],
        },
      ],
      due: 1,
      waiting: 0,
    });
    // Copies of an edition the store hides, or of a hidden book, aren't news yet.
    expect(planAlerts([alert({ edition: edition({ stockQty: 3, isActive: false }) })], shown, []).due).toBe(0);
    expect(planAlerts([alert({ edition: edition({ stockQty: 3 }) })], new Set(), []).due).toBe(0);
  });

  it('sends a price drop once it costs less than when they asked, sale price included', () => {
    const asked = { kind: 'PRICE_DROP' as const, belowPaisa: 150_000 };
    expect(planAlerts([alert(asked)], shown, []).due).toBe(0);
    expect(
      planAlerts([alert({ ...asked, edition: edition({ salePricePaisa: 120_000 }) })], shown, []).groups[0]!.book,
    ).toMatchObject({ pricePaisa: 120_000 });
    expect(planAlerts([alert({ ...asked, edition: edition({ pricePaisa: 149_900 }) })], shown, []).due).toBe(1);
  });

  it('sends new books by an author followed: those after they asked, or after they were last told, newest first', () => {
    const umera = { id: 'c1', slug: 'umera-ahmed', name: 'Umera Ahmed' };
    const books: AuthoredBook[] = [
      { contributorId: 'c1', slug: 'peer-e-kamil', title: 'Peer-e-Kamil', createdAt: day(1) },
      { contributorId: 'c1', slug: 'aab-e-hayat', title: 'Aab-e-Hayat', createdAt: day(5) },
      { contributorId: 'c1', slug: 'alif', title: 'Alif', createdAt: day(9) },
      { contributorId: 'c2', slug: 'raja-gidh', title: 'Raja Gidh', createdAt: day(9) },
    ];
    const follow = alert({ kind: 'NEW_BOOKS', edition: null, contributor: umera, createdAt: day(3) });
    const plan = planAlerts([follow], shown, books);
    expect(plan.groups[0]).toMatchObject({
      kind: 'NEW_BOOKS',
      book: null,
      author: { slug: 'umera-ahmed', name: 'Umera Ahmed' },
    });
    expect(plan.groups[0]!.recipients[0]!.newBooks.map((b) => b.title)).toEqual(['Alif', 'Aab-e-Hayat']);
    expect(planAlerts([{ ...follow, notifiedAt: day(9) }], shown, books)).toMatchObject({ due: 0, waiting: 1 });
  });

  it('puts the customers waiting for the same thing together, and counts the rest as waiting', () => {
    const back = edition({ stockQty: 2 });
    const plan = planAlerts(
      [
        alert({ id: 'a1', edition: back, createdAt: day(1) }),
        alert({
          id: 'a2',
          edition: back,
          createdAt: day(2),
          channel: 'EMAIL',
          user: { name: 'Bilal', phone: null, email: 'b@example.test' },
        }),
        alert({ id: 'a3', edition: edition({ id: 'e2', workId: 'w1' }) }),
      ],
      shown,
      [],
    );
    expect(plan.groups).toHaveLength(1);
    expect(plan.groups[0]!.recipients.map((r) => [r.alertId, r.channel])).toEqual([
      ['a1', 'WHATSAPP'],
      ['a2', 'EMAIL'],
    ]);
    expect(plan).toMatchObject({ due: 2, waiting: 1 });
  });
});
