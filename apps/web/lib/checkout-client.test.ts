import { describe, expect, it, vi } from 'vitest';
import { fetchQuote, submitOrder, trackOrder } from './checkout-client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const items = [{ editionId: '0190f1e6-7b5c-7cc0-8000-00000000000a', quantity: 1 }];

describe('fetchQuote', () => {
  it('asks the API for today’s prices (and delivery for a city), or gives null when it can’t', async () => {
    const fetchImpl = vi.fn(async () => json(200, { lines: [] }));
    await expect(fetchQuote(items, 'Lahore', fetchImpl)).resolves.toEqual({ lines: [] });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/checkout/quote');
    expect(JSON.parse(String(init.body))).toEqual({ items, city: 'Lahore' });
    await expect(fetchQuote(items, undefined, async () => json(500, {}))).resolves.toBeNull();
    await expect(
      fetchQuote(items, undefined, async () => {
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
