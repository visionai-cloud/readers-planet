import { describe, expect, it } from 'vitest';
import {
  parseOrdersQuery,
  paymentBadge,
  deliveryBadge,
  historyBadges,
  queueCells,
  ordersApiPath,
  ordersExportHref,
  ordersHref,
  orderStatus,
  orderTime,
  shelfLabel,
  eventLabel,
  zoneFromForm,
  zoneToForm,
} from './admin-orders';

describe('the orders list address', () => {
  it('starts on the orders to confirm, and leaves defaults out of links', () => {
    expect(parseOrdersQuery({})).toEqual({ view: 'to-confirm', page: 1 });
    expect(parseOrdersQuery({ view: 'bogus', q: ' RP-10532 ', page: '0' })).toEqual({
      view: 'to-confirm',
      q: 'RP-10532',
      page: 1,
    });
    expect(ordersHref({ view: 'to-confirm' })).toBe('/admin/orders');
    expect(ordersHref({ view: 'all', q: 'sana', page: 2 })).toBe('/admin/orders?view=all&q=sana&page=2');
  });
});

describe('orderStatus', () => {
  it('says where an order is, in staff’s words', () => {
    expect(orderStatus({ status: 'PENDING_CONFIRMATION', fulfilmentStatus: 'UNFULFILLED' })).toEqual({
      label: 'To confirm',
      tone: 'warn',
    });
    expect(orderStatus({ status: 'CONFIRMED', fulfilmentStatus: 'UNFULFILLED' })).toEqual({
      label: 'To ship',
      tone: 'pre',
    });
    expect(orderStatus({ status: 'CONFIRMED', fulfilmentStatus: 'SHIPPED' })).toEqual({
      label: 'Shipped',
      tone: 'pre',
    });
    expect(orderStatus({ status: 'COMPLETED', fulfilmentStatus: 'DELIVERED' })).toEqual({
      label: 'Delivered',
      tone: 'ok',
    });
    expect(orderStatus({ status: 'CANCELLED', fulfilmentStatus: 'UNFULFILLED' })).toEqual({
      label: 'Cancelled',
      tone: 'out',
    });
    // A parcel that came back closes its order: said as returned, and whether it had been paid.
    expect(orderStatus({ status: 'CANCELLED', fulfilmentStatus: 'RETURNED_TO_ORIGIN' })).toEqual({
      label: 'Returned',
      tone: 'out',
    });
    expect(
      orderStatus({
        status: 'CANCELLED',
        fulfilmentStatus: 'RETURNED_TO_ORIGIN',
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus: 'PAID',
      }),
    ).toEqual({ label: 'Returned, paid', tone: 'warn' });
    const bank = (paymentStatus: 'UNPAID' | 'AWAITING_VERIFICATION') =>
      orderStatus({
        status: 'PENDING_CONFIRMATION',
        fulfilmentStatus: 'UNFULFILLED',
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus,
      });
    expect(bank('UNPAID')).toEqual({ label: 'Awaiting payment', tone: 'out' });
    expect(bank('AWAITING_VERIFICATION')).toEqual({ label: 'To verify', tone: 'warn' });
    expect(
      orderStatus({
        status: 'CANCELLED',
        fulfilmentStatus: 'UNFULFILLED',
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus: 'PAID',
      }),
    ).toEqual({ label: 'Cancelled, refund owed', tone: 'warn' });
  });
});

describe('shelfLabel', () => {
  it('says how many copies came from the shelf and how many to order in', () => {
    expect(shelfLabel({ quantity: 2, stockTaken: 2 })).toBe('From the shelf');
    expect(shelfLabel({ quantity: 3, stockTaken: 1 })).toBe('1 from the shelf, 2 to order in');
    expect(shelfLabel({ quantity: 1, stockTaken: 0 })).toBe('To order in');
  });
});

describe('eventLabel', () => {
  it('names each step in the timeline', () => {
    expect(eventLabel('placed')).toBe('Order placed');
    expect(eventLabel('confirmed')).toBe('Confirmed with the customer');
    expect(eventLabel('cancelled')).toBe('Cancelled');
    expect(eventLabel('shipped')).toBe('Handed to the courier');
    // Whether cash was collected is the event's own message: only cash-on-delivery orders say so.
    expect(eventLabel('delivered')).toBe('Delivered');
    expect(eventLabel('note')).toBe('Note');
    expect(eventLabel('receipt_sent')).toBe('Receipt sent by the customer');
    expect(eventLabel('payment_verified')).toBe('Payment received');
    expect(eventLabel('payment_rejected')).toBe('Receipt rejected');
    expect(eventLabel('refunded')).toBe('Refunded');
    expect(eventLabel('expired')).toBe('Cancelled: not paid in time');
    expect(eventLabel('returned')).toBe('Parcel came back');
    expect(eventLabel('something-new')).toBe('something-new');
  });
});

describe('orderTime', () => {
  it('shows times in Pakistan, wherever the server runs', () => {
    expect(orderTime('2026-12-17T09:05:00.000Z')).toBe('17 Dec 2026, 2:05 pm');
  });
});

describe('the delivery zone form', () => {
  const zone = {
    id: 'z1',
    name: 'Lahore',
    cities: ['Lahore', 'Kasur'],
    firstKgPaisa: 15_000,
    extraKgPaisa: 5_050,
    freeOverPaisa: 300_000,
    codAllowed: true,
    etaMinDays: 1,
    etaMaxDays: 2,
    sortOrder: 0,
  };

  it('shows fees in rupees and cities one per line, and reads them back', () => {
    const form = zoneToForm(zone);
    expect(form).toMatchObject({
      cities: 'Lahore\nKasur',
      firstKg: '150',
      extraKg: '50.50',
      freeOver: '3000',
      etaMin: '1',
    });
    const { id: _, ...input } = zone;
    expect(zoneFromForm(form)).toEqual({ ok: true, data: input });
  });

  it('reads a blank free-delivery amount as "never free", and says what is wrong', () => {
    expect(zoneFromForm({ ...zoneToForm(zone), freeOver: '' })).toMatchObject({
      ok: true,
      data: { freeOverPaisa: null },
    });
    expect(zoneFromForm({ ...zoneToForm(zone), firstKg: 'cheap', etaMin: 'x', name: '' })).toEqual({
      ok: false,
      errors: {
        firstKg: 'Enter an amount in rupees, like 150',
        etaMin: 'Enter a whole number of days',
        name: 'Name the zone',
      },
    });
  });
});

describe('paymentBadge and deliveryBadge', () => {
  it('say where the money is: to collect on delivery, paid ahead, a receipt to check', () => {
    const o = { status: 'PENDING_CONFIRMATION', paymentMethod: 'COD', paymentStatus: 'UNPAID' } as const;
    expect(paymentBadge(o)).toEqual({ method: 'COD', label: 'To collect', tone: 'warn' });
    expect(paymentBadge({ ...o, paymentStatus: 'PAID' })).toMatchObject({ label: 'Collected', tone: 'ok' });
    expect(paymentBadge({ ...o, paymentMethod: 'BANK_TRANSFER', paymentStatus: 'AWAITING_VERIFICATION' })).toEqual({
      method: 'Bank transfer',
      label: 'Receipt sent',
      tone: 'info',
    });
    expect(paymentBadge({ ...o, status: 'CANCELLED' })).toMatchObject({ label: 'Not paid' });
  });

  it('say where the parcel is', () => {
    expect(deliveryBadge({ status: 'CONFIRMED', fulfilmentStatus: 'UNFULFILLED' })).toEqual({
      label: 'To pack',
      tone: 'warn',
    });
    expect(deliveryBadge({ status: 'PENDING_CONFIRMATION', fulfilmentStatus: 'UNFULFILLED' })).toMatchObject({
      label: 'Waiting',
    });
    expect(deliveryBadge({ status: 'CONFIRMED', fulfilmentStatus: 'SHIPPED' })).toMatchObject({
      label: 'With courier',
    });
    expect(deliveryBadge({ status: 'COMPLETED', fulfilmentStatus: 'RETURNED_TO_ORIGIN' })).toMatchObject({
      label: 'Returned',
      tone: 'bad',
    });
  });
});

describe('historyBadges (the customer’s other orders)', () => {
  it('says a first order is one, and counts the others, a refusal at the door marked', () => {
    expect(historyBadges({ orders: 0, delivered: 0, refused: 0, cancelled: 0, prepay: false })).toEqual([
      { label: 'First order', tone: 'neutral' },
    ]);
    expect(historyBadges({ orders: 4, delivered: 3, refused: 1, cancelled: 0, prepay: false })).toEqual([
      { label: '4 other orders', tone: 'neutral' },
      { label: '3 delivered', tone: 'ok' },
      { label: '1 refused at the door', tone: 'bad' },
    ]);
    expect(historyBadges({ orders: 1, delivered: 0, refused: 0, cancelled: 1, prepay: false })).toEqual([
      { label: '1 other order', tone: 'neutral' },
      { label: '1 cancelled', tone: 'neutral' },
    ]);
  });

  it('says the number must pay first: after two parcels came back, or when staff put it on prepay', () => {
    expect(historyBadges({ orders: 2, delivered: 0, refused: 2, cancelled: 0, prepay: true })).toEqual([
      { label: '2 other orders', tone: 'neutral' },
      { label: '2 refused at the door', tone: 'bad' },
      { label: 'Prepay only', tone: 'bad' },
    ]);
  });
});

describe('ordersExportHref', () => {
  it('exports the list on screen, every page, with its search', () => {
    expect(ordersExportHref(parseOrdersQuery({ view: 'to-ship', q: 'Ayesha', page: '3' }))).toBe(
      '/api/v1/admin/orders/export?view=to-ship&q=Ayesha',
    );
    expect(ordersExportHref(parseOrdersQuery({}))).toBe('/api/v1/admin/orders/export?view=to-confirm');
  });
});

describe('queueCells (the COD queue’s columns)', () => {
  const queue = (over: object = {}) => ({
    calls: 0,
    lastCall: null,
    history: { orders: 0, delivered: 0, refused: 0, prepay: false },
    ...over,
  });

  it('says a new order is new and not called, and counts the calls with the last outcome', () => {
    expect(queueCells(queue())).toEqual({
      attempt: { label: 'New', tone: 'info' },
      lastCall: 'Not called yet',
      flags: [{ label: 'New customer', tone: 'info' }],
    });
    expect(
      queueCells(queue({ calls: 2, lastCall: { outcome: 'call-back', at: '2026-12-17T04:00:00.000Z' } })),
    ).toMatchObject({ attempt: { label: '2 calls', tone: 'warn' }, lastCall: 'Call back later' });
    expect(
      queueCells(queue({ calls: 1, lastCall: { outcome: 'no-answer', at: '2026-12-17T04:00:00.000Z' } })).attempt,
    ).toEqual({ label: '1 call', tone: 'warn' });
  });

  it('flags a returning customer, and refusals before', () => {
    expect(queueCells(queue({ history: { orders: 3, delivered: 2, refused: 1, prepay: false } })).flags).toEqual([
      { label: 'Returning customer', tone: 'ok' },
      { label: '1 refused before', tone: 'bad' },
    ]);
    expect(queueCells(queue({ history: { orders: 1, delivered: 0, refused: 0, prepay: false } })).flags).toEqual([]);
    // Placed before the second parcel came back: ask for payment before sending it.
    expect(queueCells(queue({ history: { orders: 2, delivered: 0, refused: 2, prepay: true } })).flags).toEqual([
      { label: '2 refused before', tone: 'bad' },
      { label: 'Prepay only', tone: 'bad' },
    ]);
  });
});

describe('the Prepay only flag follows the number’s state, not only its refusals', () => {
  it('shows for a number staff put on prepay, and not for one they lifted', () => {
    const q = (history: { orders: number; delivered: number; refused: number; prepay: boolean }) => ({
      calls: 0,
      lastCall: null,
      history,
    });
    expect(queueCells(q({ orders: 1, delivered: 1, refused: 0, prepay: true })).flags).toContainEqual({
      label: 'Prepay only',
      tone: 'bad',
    });
    expect(queueCells(q({ orders: 2, delivered: 0, refused: 2, prepay: false })).flags).not.toContainEqual({
      label: 'Prepay only',
      tone: 'bad',
    });
    expect(historyBadges({ orders: 2, delivered: 0, refused: 2, cancelled: 0, prepay: false })).not.toContainEqual({
      label: 'Prepay only',
      tone: 'bad',
    });
  });
});

describe('the lists’ filters', () => {
  it('are read from the address, each bad one dropped on its own', () => {
    expect(
      parseOrdersQuery({
        view: 'all',
        payment: 'COD',
        city: ' Karachi ',
        from: '2026-12-01',
        to: 'yesterday',
        sort: 'oldest',
      }),
    ).toEqual({ view: 'all', page: 1, payment: 'COD', city: 'Karachi', from: '2026-12-01', sort: 'oldest' });
  });

  it('travel in the list’s links, the API path and the export, in one order', () => {
    const q = parseOrdersQuery({
      view: 'all',
      q: 'sana',
      payment: 'COD',
      city: 'Lahore',
      from: '2026-12-01',
      sort: 'oldest',
    });
    expect(ordersHref(q)).toBe('/admin/orders?view=all&q=sana&payment=COD&city=Lahore&from=2026-12-01&sort=oldest');
    expect(ordersApiPath(q)).toBe(
      'v1/admin/orders?view=all&page=1&q=sana&payment=COD&city=Lahore&from=2026-12-01&sort=oldest',
    );
    expect(ordersExportHref(q)).toBe(
      '/api/v1/admin/orders/export?view=all&q=sana&payment=COD&city=Lahore&from=2026-12-01&sort=oldest',
    );
  });
});
