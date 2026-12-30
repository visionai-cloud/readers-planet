import { describe, expect, it } from 'vitest';
import {
  addCopies,
  addSetToCart,
  addToCart,
  buySetMessage,
  cartCount,
  cartSavings,
  plural,
  readCart,
  removeFromCart,
  restoreToCart,
  setQuantity,
  tryAddToCart,
} from './cart';

const A = '0190f1e6-7b5c-7cc0-8000-00000000000a';
const B = '0190f1e6-7b5c-7cc0-8000-00000000000b';

describe('readCart', () => {
  it('reads what was saved, and ignores anything broken or tampered with', () => {
    expect(readCart(JSON.stringify([{ editionId: A, quantity: 2 }]))).toEqual([{ editionId: A, quantity: 2 }]);
    expect(readCart(null)).toEqual([]);
    expect(readCart('not json')).toEqual([]);
    expect(readCart('{"editionId":1}')).toEqual([]);
    expect(
      readCart(
        JSON.stringify([
          { editionId: 'not-a-uuid', quantity: 1 },
          { editionId: A, quantity: 99 },
          { editionId: A, quantity: 1 },
          { editionId: B, quantity: 0 },
          { editionId: B, quantity: 2.5 },
        ]),
      ),
    ).toEqual([{ editionId: A, quantity: 10 }]);
  });
});

describe('changing the cart', () => {
  it('adds a book, or one more of it, up to 10 of each', () => {
    let cart = addToCart([], A);
    cart = addToCart(cart, B);
    cart = addToCart(cart, A);
    expect(cart).toEqual([
      { editionId: A, quantity: 2 },
      { editionId: B, quantity: 1 },
    ]);
    expect(addToCart([{ editionId: A, quantity: 10 }], A)).toEqual([{ editionId: A, quantity: 10 }]);
    expect(cartCount(cart)).toBe(3);
  });

  it('sets a quantity (0 removes the book), and removes a book', () => {
    const cart = [
      { editionId: A, quantity: 2 },
      { editionId: B, quantity: 1 },
    ];
    expect(setQuantity(cart, A, 5)).toEqual([
      { editionId: A, quantity: 5 },
      { editionId: B, quantity: 1 },
    ]);
    expect(setQuantity(cart, A, 0)).toEqual([{ editionId: B, quantity: 1 }]);
    expect(setQuantity(cart, A, 40)).toEqual([
      { editionId: A, quantity: 10 },
      { editionId: B, quantity: 1 },
    ]);
    expect(removeFromCart(cart, B)).toEqual([{ editionId: A, quantity: 2 }]);
  });

  it('holds at most 30 different books', () => {
    const full = Array.from({ length: 30 }, (_, i) => ({
      editionId: `0190f1e6-7b5c-7cc0-8000-${String(i).padStart(12, '0')}`,
      quantity: 1,
    }));
    expect(addToCart(full, A)).toBe(full);
  });
});

describe('tryAddToCart', () => {
  it('says whether the book was added, or why not (10 copies, or 30 books, at most)', () => {
    expect(tryAddToCart([], A)).toEqual({ cart: [{ editionId: A, quantity: 1 }], outcome: 'added' });
    const ten = [{ editionId: A, quantity: 10 }];
    expect(tryAddToCart(ten, A)).toEqual({ cart: ten, outcome: 'most-copies' });
    const full = Array.from({ length: 30 }, (_, i) => ({
      editionId: `0190f1e6-7b5c-7cc0-8000-${String(i).padStart(12, '0')}`,
      quantity: 1,
    }));
    expect(tryAddToCart(full, A)).toEqual({ cart: full, outcome: 'cart-full' });
  });
});

describe('addCopies', () => {
  const A = '00000000-0000-4000-8000-000000000001';
  const B = '00000000-0000-4000-8000-000000000002';

  it('adds the copies chosen, up to 10 of a book', () => {
    expect(addCopies([], A, 3)).toEqual({ cart: [{ editionId: A, quantity: 3 }], added: 3, outcome: 'added' });
    expect(addCopies([{ editionId: A, quantity: 8 }], A, 5)).toEqual({
      cart: [{ editionId: A, quantity: 10 }],
      added: 2,
      outcome: 'most-copies',
    });
    expect(addCopies([{ editionId: A, quantity: 10 }], A, 1).outcome).toBe('most-copies');
  });

  it('leaves a full cart as it is', () => {
    const full = Array.from({ length: 30 }, (_, i) => ({
      editionId: `00000000-0000-4000-8000-${String(i + 10).padStart(12, '0')}`,
      quantity: 1,
    }));
    expect(addCopies(full, B, 1)).toEqual({ cart: full, added: 0, outcome: 'cart-full' });
  });
});

describe('restoreToCart (Undo after Remove)', () => {
  const a = { editionId: '11111111-1111-4111-8111-111111111111', quantity: 2 };
  const b = { editionId: '22222222-2222-4222-8222-222222222222', quantity: 1 };
  const c = { editionId: '33333333-3333-4333-8333-333333333333', quantity: 3 };

  it('puts the book back where it was, with its quantity', () => {
    expect(restoreToCart([a, c], b, 1)).toEqual([a, b, c]);
    expect(restoreToCart([b, c], a, 0)).toEqual([a, b, c]);
    // The cart got shorter meanwhile: at the end.
    expect(restoreToCart([], c, 2)).toEqual([c]);
  });

  it('leaves the cart alone when the book is back already (added again meanwhile) or the cart is full', () => {
    const again = { ...b, quantity: 5 };
    expect(restoreToCart([a, again], b, 1)).toEqual([a, again]);
    const full = Array.from({ length: 30 }, (_, i) => ({
      editionId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      quantity: 1,
    }));
    expect(restoreToCart(full, a, 0)).toBe(full);
  });
});

describe('cartSavings (the cart summary’s You save)', () => {
  it('adds up what the sale prices take off, per copy', () => {
    expect(
      cartSavings([
        { unitPricePaisa: 109_500, wasPaisa: 146_000, quantity: 2 },
        { unitPricePaisa: 85_000, wasPaisa: null, quantity: 1 },
      ]),
    ).toBe(73_000);
    expect(cartSavings([{ unitPricePaisa: 85_000, wasPaisa: null, quantity: 3 }])).toBe(0);
  });
});

describe("addSetToCart (Buy the set on an author's page)", () => {
  const C = '0190f1e6-7b5c-7cc0-8000-00000000000c';
  it('adds one copy of each book not in the cart yet, and says which were there already', () => {
    expect(addSetToCart([{ editionId: B, quantity: 2 }], [A, B, C])).toEqual({
      cart: [
        { editionId: B, quantity: 2 },
        { editionId: A, quantity: 1 },
        { editionId: C, quantity: 1 },
      ],
      added: 2,
      already: 1,
      left: 0,
    });
  });

  it('stops at a full cart, counting the books left out', () => {
    const full = Array.from({ length: 29 }, (_, i) => ({
      editionId: `0190f1e6-7b5c-7cc0-8000-${String(i).padStart(12, '0')}`,
      quantity: 1,
    }));
    const result = addSetToCart(full, [A, B]);
    expect(result).toMatchObject({ added: 1, already: 0, left: 1 });
    expect(result.cart).toHaveLength(30);
  });
});

describe('buySetMessage (what Buy the set says)', () => {
  it("says what went in, and what didn't and why", () => {
    expect(buySetMessage({ added: 3, already: 0, left: 0, unavailable: 0 })).toBe('3 books added to your cart.');
    expect(buySetMessage({ added: 1, already: 1, left: 0, unavailable: 1 })).toBe(
      '1 book added to your cart. 1 was in it already. 1 can’t be ordered now.',
    );
    expect(buySetMessage({ added: 0, already: 2, left: 0, unavailable: 0 })).toBe('They’re all in your cart already.');
    expect(buySetMessage({ added: 1, already: 0, left: 2, unavailable: 0 })).toBe(
      '1 book added to your cart. 2 didn’t fit: an order takes up to 30 different books.',
    );
  });
});

describe('plural', () => {
  it('counts one and many', () => {
    expect([plural(1, 'book'), plural(3, 'book')]).toEqual(['1 book', '3 books']);
  });
});
