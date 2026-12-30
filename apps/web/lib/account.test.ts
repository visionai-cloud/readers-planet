import type { AccountOrderSummary } from '@rp/shared/account';
import type { WorkCard } from '@rp/shared/catalog';
import { describe, expect, it } from 'vitest';
import {
  buyAgain,
  reviewableBooks,
  inStockEditions,
  isSavedAddress,
  itemsTitle,
  orderBadge,
  orderGroup,
  parseOrderFilter,
  wishlistShareText,
} from './account';

const order = (over: Partial<AccountOrderSummary> = {}) => ({
  status: 'PENDING_CONFIRMATION' as const,
  fulfilmentStatus: 'UNFULFILLED' as const,
  paymentMethod: 'COD' as const,
  paymentStatus: 'UNPAID' as const,
  ...over,
});

const card = (slug: string, state: WorkCard['edition']['availability']['state'], canBuy = true): WorkCard => ({
  slug,
  title: slug.replace(/-/g, ' '),
  titleUr: null,
  authors: [{ slug: 'a', name: 'Cal Newport' }],
  editionCount: 1,
  rating: null,
  edition: {
    id: `ed-${slug}`,
    format: 'PAPERBACK',
    languageCode: 'en',
    coverPath: null,
    price: { pricePaisa: 100_000, salePricePaisa: null } as unknown as WorkCard['edition']['price'],
    availability: { state, canBuy },
  },
});

describe('orderGroup and parseOrderFilter', () => {
  it('sorts orders into in progress, delivered, and cancelled or returned', () => {
    expect(orderGroup(order())).toBe('open');
    expect(orderGroup(order({ status: 'CONFIRMED', fulfilmentStatus: 'SHIPPED' }))).toBe('open');
    expect(orderGroup(order({ status: 'CONFIRMED', fulfilmentStatus: 'DELIVERED' }))).toBe('delivered');
    expect(orderGroup(order({ status: 'COMPLETED' }))).toBe('delivered');
    expect(orderGroup(order({ status: 'CANCELLED' }))).toBe('closed');
    expect(orderGroup(order({ status: 'CONFIRMED', fulfilmentStatus: 'RETURNED_TO_ORIGIN' }))).toBe('closed');
  });

  it('reads the filter from the address, else All', () => {
    expect(parseOrderFilter('delivered')).toBe('delivered');
    expect(parseOrderFilter('nonsense')).toBe('all');
    expect(parseOrderFilter(undefined)).toBe('all');
  });
});

describe('orderBadge', () => {
  it('says where each order is', () => {
    expect(orderBadge(order())).toEqual({ label: 'Waiting for our call', tone: 'warn' });
    expect(orderBadge(order({ paymentMethod: 'BANK_TRANSFER' }))).toEqual({
      label: 'Waiting for your transfer',
      tone: 'warn',
    });
    expect(orderBadge(order({ paymentMethod: 'BANK_TRANSFER', paymentStatus: 'AWAITING_VERIFICATION' })).label).toBe(
      'Checking your receipt',
    );
    expect(orderBadge(order({ status: 'CONFIRMED' }))).toEqual({ label: 'Being packed', tone: 'info' });
    expect(orderBadge(order({ status: 'CONFIRMED', fulfilmentStatus: 'SHIPPED' })).label).toBe('Shipped');
    expect(orderBadge(order({ status: 'COMPLETED', fulfilmentStatus: 'DELIVERED' }))).toEqual({
      label: 'Delivered',
      tone: 'ok',
    });
    expect(orderBadge(order({ status: 'CANCELLED', paymentStatus: 'REFUNDED' })).label).toBe('Cancelled, refunded');
    expect(orderBadge(order({ status: 'CANCELLED' })).label).toBe('Cancelled');
    // A parcel that came back closes its order: said as returned, not cancelled.
    expect(orderBadge(order({ status: 'CANCELLED', fulfilmentStatus: 'RETURNED_TO_ORIGIN' }))).toEqual({
      label: 'Returned to us',
      tone: 'neutral',
    });
  });
});

describe('itemsTitle', () => {
  it('names the first book and counts the rest', () => {
    expect(itemsTitle([{ title: 'Deep Work' }])).toBe('Deep Work');
    expect(itemsTitle([{ title: 'Atomic Habits' }, { title: 'Dune' }, { title: 'Ikigai' }])).toBe(
      'Atomic Habits and 2 more',
    );
  });
});

describe('reviewableBooks (Write a review on an order)', () => {
  const order = (state: Partial<Parameters<typeof reviewableBooks>[0]>) => ({
    status: 'COMPLETED' as const,
    fulfilmentStatus: 'DELIVERED' as const,
    paymentMethod: 'COD' as const,
    paymentStatus: 'PAID' as const,
    items: [
      {
        title: 'Atomic Habits',
        quantity: 1,
        editionId: 'e1',
        titleUr: null,
        coverPath: null,
        workSlug: 'atomic-habits',
      },
      {
        title: 'Atomic Habits (hardcover)',
        quantity: 1,
        editionId: 'e2',
        titleUr: null,
        coverPath: null,
        workSlug: 'atomic-habits',
      },
      { title: 'Gone', quantity: 1, editionId: null, titleUr: null, coverPath: null, workSlug: null },
      { title: 'Raja Gidh', quantity: 2, editionId: 'e3', titleUr: null, coverPath: null, workSlug: 'raja-gidh' },
    ],
    ...state,
  });

  it('is each book of a delivered order once (one review covers every edition), skipping ones gone from the shop', () => {
    expect(reviewableBooks(order({}))).toEqual([
      { slug: 'atomic-habits', title: 'Atomic Habits' },
      { slug: 'raja-gidh', title: 'Raja Gidh' },
    ]);
  });

  it('is nothing until the order reaches them, or when it was cancelled or came back', () => {
    expect(reviewableBooks(order({ status: 'CONFIRMED', fulfilmentStatus: 'SHIPPED' }))).toEqual([]);
    expect(reviewableBooks(order({ status: 'CANCELLED', fulfilmentStatus: 'UNFULFILLED' }))).toEqual([]);
    expect(reviewableBooks(order({ status: 'CANCELLED', fulfilmentStatus: 'RETURNED_TO_ORIGIN' }))).toEqual([]);
  });
});

describe('buyAgain', () => {
  it('adds each book’s copies to the cart, skipping ones no longer sold', () => {
    const items = [
      { title: 'A', quantity: 2, editionId: 'e1', titleUr: null, coverPath: null, workSlug: 'a' },
      { title: 'Gone', quantity: 1, editionId: null, titleUr: null, coverPath: null, workSlug: null },
      { title: 'B', quantity: 1, editionId: 'e2', titleUr: null, coverPath: null, workSlug: 'b' },
    ];
    expect(buyAgain([{ editionId: 'e2', quantity: 1 }], items)).toEqual({
      cart: [
        { editionId: 'e2', quantity: 2 },
        { editionId: 'e1', quantity: 2 },
      ],
      added: 3,
    });
  });
});

describe('the wishlist’s buttons', () => {
  const cards = [card('deep-work', 'in_stock'), card('dune', 'on_order'), card('mindset', 'out_of_stock', false)];

  it('puts only the books in stock in the cart', () => {
    expect(inStockEditions(cards)).toEqual(['ed-deep-work']);
  });

  it('shares each book with its author and link', () => {
    expect(wishlistShareText(cards.slice(0, 2), 'https://rp.pk')).toBe(
      [
        'My Readers Planet wishlist:',
        '• deep work, Cal Newport: https://rp.pk/books/deep-work',
        '• dune, Cal Newport: https://rp.pk/books/dune',
      ].join('\n'),
    );
  });
});

describe('isSavedAddress', () => {
  const saved = [{ city: 'Lahore', area: 'Model Town', line1: 'House 1, Street 2' }];

  it('matches an address already saved, whatever its capitals and spacing', () => {
    expect(isSavedAddress(saved, { city: 'lahore', area: ' model town', line1: 'House 1,  Street 2' })).toBe(true);
  });

  it('tells a different house or area apart', () => {
    expect(isSavedAddress(saved, { city: 'Lahore', area: 'Model Town', line1: 'House 9' })).toBe(false);
    expect(isSavedAddress(saved, { city: 'Lahore', area: 'Gulberg', line1: 'House 1, Street 2' })).toBe(false);
    expect(isSavedAddress([], { city: 'Lahore', area: 'Gulberg', line1: 'House 1' })).toBe(false);
  });
});
