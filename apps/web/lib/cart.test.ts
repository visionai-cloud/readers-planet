import { describe, expect, it } from 'vitest';
import { addToCart, cartCount, readCart, removeFromCart, setQuantity, tryAddToCart } from './cart';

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
