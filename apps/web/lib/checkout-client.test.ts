import type { CheckoutQuote } from '@rp/shared/checkout';
import { describe, expect, it, vi } from 'vitest';
import {
  checkoutTotal,
  codDetail,
  fetchPaymentMethods,
  fetchQuote,
  giftWrapFee,
  orderBlocked,
  submitOrder,
  trackOrder,
  uploadReceipt,
} from './checkout-client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const items = [{ editionId: '0190f1e6-7b5c-7cc0-8000-00000000000a', quantity: 1 }];

describe('fetchQuote', () => {
  it('asks the API for today’s prices (and delivery for a city), or gives null when it can’t', async () => {
    const fetchImpl = vi.fn(async () => json(200, { lines: [] }));
    await expect(fetchQuote(items, 'Lahore', null, fetchImpl)).resolves.toEqual({ lines: [] });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/checkout/quote');
    expect(JSON.parse(String(init.body))).toEqual({ items, city: 'Lahore' });
    // With a discount code.
    await fetchQuote(items, undefined, 'SAVE10', fetchImpl);
    expect(JSON.parse(String((fetchImpl.mock.calls[1] as unknown as [string, RequestInit])[1].body))).toEqual({
      items,
      code: 'SAVE10',
    });
    // With gift wrap ticked (left out when it isn't).
    await fetchQuote(items, 'Lahore', null, fetchImpl, true);
    expect(JSON.parse(String((fetchImpl.mock.calls[2] as unknown as [string, RequestInit])[1].body))).toEqual({
      items,
      city: 'Lahore',
      giftWrap: true,
    });
    await expect(fetchQuote(items, undefined, null, async () => json(500, {}))).resolves.toBeNull();
    await expect(
      fetchQuote(items, undefined, null, async () => {
        throw new TypeError('offline');
      }),
    ).resolves.toBeNull();
  });
});

describe('submitOrder', () => {
  const order = { checkoutId: 'c', items } as never;

  it('gives the placed order', async () => {
    await expect(submitOrder(order, async () => json(201, { number: 10001, token: 't' }))).resolves.toEqual({
      ok: true,
      order: { number: 10001, token: 't' },
    });
  });

  it('puts the API’s messages on the fields they name', async () => {
    const res = json(400, {
      error: { code: 'VALIDATION_FAILED', issues: [{ path: 'body.phone', message: 'Enter a mobile number' }] },
    });
    await expect(submitOrder(order, async () => res)).resolves.toEqual({
      ok: false,
      message: 'Check the highlighted fields.',
      errors: { phone: 'Enter a mobile number' },
      cartChanged: false,
    });
  });

  it('says when the cart changed (stock, prices), when there are too many orders, or the shop can’t be reached', async () => {
    await expect(
      submitOrder(order, async () => json(409, { error: { code: 'CART_CHANGED', message: 'Only 1 left' } })),
    ).resolves.toEqual({ ok: false, message: 'Only 1 left', errors: {}, cartChanged: true });
    // Parcels to the number came back: it pays first, so the page offers bank transfer instead.
    await expect(
      submitOrder(order, async () =>
        json(409, { error: { code: 'PREPAY_REQUIRED', message: 'Pay by bank transfer instead.' } }),
      ),
    ).resolves.toEqual({
      ok: false,
      message: 'Pay by bank transfer instead.',
      errors: {},
      cartChanged: false,
      payFirst: true,
    });
    await expect(
      submitOrder(order, async () => json(429, { error: { code: 'TOO_MANY_ORDERS', message: 'Message us' } })),
    ).resolves.toMatchObject({ ok: false, message: 'Message us', cartChanged: false });
    await expect(
      submitOrder(order, async () => {
        throw new TypeError('offline');
      }),
    ).resolves.toMatchObject({ ok: false, message: 'The shop can’t be reached. Check your connection and try again.' });
    await expect(
      submitOrder(order, async () => json(500, { error: { code: 'INTERNAL', message: 'x' } })),
    ).resolves.toMatchObject({
      ok: false,
      message: 'Something went wrong on our side. Your order wasn’t placed. Try again in a moment.',
    });
  });
});

describe('trackOrder', () => {
  it('gives the order, or what to check, or that there were too many tries', async () => {
    const fetchImpl = vi.fn(async () => json(200, { number: 10001 }));
    await expect(trackOrder('RP-10001', '0300 1234567', fetchImpl)).resolves.toEqual({
      ok: true,
      order: { number: 10001 },
    });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/orders/track');
    expect(JSON.parse(String(init.body))).toEqual({ number: 'RP-10001', phone: '0300 1234567' });

    const miss = json(404, { error: { code: 'NOT_FOUND', message: 'No order matches that number and phone.' } });
    await expect(trackOrder('1', '0300 1234567', async () => miss)).resolves.toEqual({
      ok: false,
      message: 'No order matches that number and phone.',
      errors: {},
    });
    const invalid = json(400, {
      error: { issues: [{ path: 'body.phone', message: 'Enter the mobile number you ordered with' }] },
    });
    await expect(trackOrder('1', 'x', async () => invalid)).resolves.toEqual({
      ok: false,
      message: 'Check the highlighted fields.',
      errors: { phone: 'Enter the mobile number you ordered with' },
    });
    await expect(
      trackOrder('1', 'x', async () => {
        throw new TypeError('offline');
      }),
    ).resolves.toEqual({
      ok: false,
      message: 'The shop can’t be reached. Check your connection and try again.',
      errors: {},
    });
  });
});

describe('fetchPaymentMethods', () => {
  it('gives the shop’s bank accounts, or none when it can’t be reached (cash on delivery still works)', async () => {
    await expect(fetchPaymentMethods(async () => json(200, { bankAccounts: [{ id: 'b1' }] }))).resolves.toEqual({
      bankAccounts: [{ id: 'b1' }],
    });
    await expect(fetchPaymentMethods(async () => json(500, {}))).resolves.toEqual({ bankAccounts: [] });
  });
});

describe('uploadReceipt', () => {
  it('sends the file itself with the order’s link, and says what went wrong in the shop’s words', async () => {
    const fetchImpl = vi.fn(async () => json(200, { number: 10001 }));
    const file = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    await expect(uploadReceipt(10001, 'tok en', file, fetchImpl)).resolves.toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/orders/10001/receipt?token=tok+en');
    expect(init.body).toBe(file);
    expect(new Headers(init.headers).get('content-type')).toBe('image/jpeg');

    const refused = async () => json(400, { error: { code: 'NOT_A_RECEIPT', message: 'This file isn’t a photo.' } });
    await expect(uploadReceipt(10001, 't', file, refused)).resolves.toEqual({
      ok: false,
      message: 'This file isn’t a photo.',
    });
    const unknown = new Blob([new Uint8Array([1])]);
    const sent = vi.fn(async () => json(200, {}));
    await uploadReceipt(10001, 't', unknown, sent);
    expect(new Headers((sent.mock.calls[0] as unknown as [string, RequestInit])[1].headers).get('content-type')).toBe(
      'application/octet-stream',
    );
  });
});

describe('orderBlocked', () => {
  // As the API sends it: one book fine, one out of stock, and the cart-wide problem.
  const mixed: Pick<CheckoutQuote, 'problems' | 'lines'> = {
    problems: ['Some books in your cart can’t be ordered as they are.'],
    lines: [
      { problem: null, problemCode: null },
      { problem: 'Out of stock', problemCode: 'OUT_OF_STOCK' },
    ] as CheckoutQuote['lines'],
  };

  it('blocks Place order when any book can’t be ordered, not only when all can’t (the API refuses either way)', () => {
    expect(orderBlocked(mixed)).toBe(true);
    expect(orderBlocked({ problems: ['We don’t deliver to Gilgit yet.'] })).toBe(true);
    expect(orderBlocked({ problems: [] })).toBe(false);
  });

  it('blocks while there are no prices yet', () => {
    expect(orderBlocked(null)).toBe(true);
    expect(orderBlocked(undefined)).toBe(true);
  });
});

describe('codDetail (under Cash on delivery at checkout)', () => {
  it('says why it can’t be chosen, never blaming the customer', () => {
    expect(codDetail({ available: true, cityTakesCod: true, city: 'Lahore' })).toBe(
      'Pay the rider when your books arrive.',
    );
    expect(codDetail({ available: false, cityTakesCod: false, city: 'Sukkur' })).toBe(
      'Not available in Sukkur yet: pay by bank transfer.',
    );
    // The number must pay first: whether parcels came back or staff chose, the option itself doesn't say (the shop's
    // message beside Place order does, when it is the parcels).
    expect(codDetail({ available: false, cityTakesCod: true, city: 'Lahore' })).toBe(
      'Not available for this number: pay by bank transfer.',
    );
  });
});

describe('checkoutTotal (the total on phones’ bar and summary)', () => {
  const quote = (over: object) => ({ subtotalPaisa: 250_000, totalPaisa: 225_000, delivery: null, ...over });
  it('takes the discount off before the city is known, and says delivery is to come', () => {
    expect(checkoutTotal(quote({}))).toBe('Rs 2,250 + delivery');
    expect(checkoutTotal(quote({ totalPaisa: 240_000, delivery: { feePaisa: 15_000 } }))).toBe('Rs 2,400');
  });
});

describe('giftWrapFee', () => {
  it('says what gift wrap adds: its fee, or free', () => {
    expect(giftWrapFee(15_000)).toBe('Rs 150');
    expect(giftWrapFee(0)).toBe('Free');
  });
});
