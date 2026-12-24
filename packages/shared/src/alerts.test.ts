import { describe, expect, it } from 'vitest';
import { alertInputSchema, alertsNotifiedSchema } from './alerts';

const ID = '01936b2e-8f2a-7c3d-9e4f-5a6b7c8d9e0f';

describe('alertInputSchema', () => {
  it("takes an edition for back in stock or a lower price, and an author's address for new books", () => {
    expect(alertInputSchema.parse({ kind: 'BACK_IN_STOCK', editionId: ID })).toEqual({
      kind: 'BACK_IN_STOCK',
      editionId: ID,
    });
    expect(alertInputSchema.parse({ kind: 'PRICE_DROP', editionId: ID })).toEqual({
      kind: 'PRICE_DROP',
      editionId: ID,
    });
    expect(alertInputSchema.parse({ kind: 'NEW_BOOKS', authorSlug: 'umera-ahmed' })).toEqual({
      kind: 'NEW_BOOKS',
      authorSlug: 'umera-ahmed',
    });
  });

  it('refuses the wrong target for the kind, an unknown kind, and anything extra', () => {
    for (const bad of [
      { kind: 'BACK_IN_STOCK', authorSlug: 'umera-ahmed' },
      { kind: 'NEW_BOOKS', editionId: ID },
      { kind: 'PRICE_DROP', editionId: 'abc' },
      { kind: 'NEW_BOOKS', authorSlug: 'Not A Slug' },
      { kind: 'SALE', editionId: ID },
      { kind: 'BACK_IN_STOCK', editionId: ID, channel: 'SMS' },
    ]) {
      expect(alertInputSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('alertsNotifiedSchema', () => {
  it('takes the alerts staff have just sent, 1 to 200 at once', () => {
    expect(alertsNotifiedSchema.parse({ ids: [ID] })).toEqual({ ids: [ID] });
    expect(alertsNotifiedSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(alertsNotifiedSchema.safeParse({ ids: Array(201).fill(ID) }).success).toBe(false);
  });
});
