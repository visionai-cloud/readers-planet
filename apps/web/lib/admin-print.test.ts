import { describe, expect, it } from 'vitest';
import type { StaffPrintJobCard } from '@rp/shared/print';
import { boardCard, jobUpdate, ratesFromForm, ratesToForm, sinceDay } from './admin-print';

const filled = () => {
  const f = ratesToForm(null);
  for (const k of Object.keys(f)) {
    if (k.startsWith('page.')) f[k] = '1.90';
    if (k.startsWith('size.')) f[k] = '1.08';
    if (k.startsWith('binding.') || k.startsWith('finish.')) f[k] = '150';
    if (k.startsWith('min.')) f[k] = '24';
    if (k.startsWith('max.')) f[k] = '800';
  }
  f['page.std.80c'] = '';
  f['from.0'] = '10';
  f['percent.0'] = '10';
  return f;
};

describe('the print rates form', () => {
  it('reads rupees as paisa and multipliers as thousandths, a blank page price as not offered', () => {
    const res = ratesFromForm(filled());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.rates.perPage.bw['80w']).toBe(190);
    expect(res.rates.perPage.std['80c']).toBeNull();
    expect(res.rates.size.A5).toBe(1080);
    expect(res.rates.binding.paperback).toBe(15_000);
    expect(res.rates.discounts).toEqual([{ from: 10, percent: 10 }]);
    // And back again, as typed.
    expect(ratesToForm(res.rates)).toMatchObject({
      'page.bw.80w': '1.90',
      'size.A5': '1.08',
      'binding.paperback': '150',
    });
  });

  it('names the fields to fix', () => {
    const f = filled();
    f['binding.spiral'] = 'lots';
    f['size.A4'] = '';
    f['min.spiral'] = '400';
    f['max.spiral'] = '300';
    const res = ratesFromForm(f);
    expect(res).toEqual({
      ok: false,
      errors: { 'size.A4': 'A multiplier, like 1.08', 'binding.spiral': 'Rupees, like 150' },
    });
    f['binding.spiral'] = '180';
    f['size.A4'] = '1.7';
    expect(ratesFromForm(f)).toEqual({
      ok: false,
      errors: { 'min.spiral': 'The fewest pages must be no more than the most' },
    });
  });
});

describe('jobUpdate', () => {
  const job = {
    status: 'RECEIVED',
    finalPaisa: null,
    quotedPaisa: 56_000,
    message: 'Your cover is too low resolution',
  } as const;
  const form = { price: '', message: job.message, staffNote: 'Called her' };

  it('saves notes without setting a price staff never typed', () => {
    expect(jobUpdate(job, 'RECEIVED', form)).toEqual({
      ok: true,
      body: { status: 'RECEIVED', message: job.message, staffNote: 'Called her' },
    });
  });

  it('sends the price only when one is typed, so asking for payment without one is refused by the API', () => {
    expect(jobUpdate(job, 'AWAITING_PAYMENT', { ...form, price: '5,300' })).toMatchObject({
      ok: true,
      body: { finalPaisa: 530_000 },
    });
    expect(jobUpdate(job, 'AWAITING_PAYMENT', form)).toMatchObject({ ok: true, body: { status: 'AWAITING_PAYMENT' } });
    expect('finalPaisa' in (jobUpdate(job, 'AWAITING_PAYMENT', form) as { body: object }).body).toBe(false);
    expect(jobUpdate(job, 'AWAITING_PAYMENT', { ...form, price: 'lots' })).toEqual({
      ok: false,
      errors: { finalPaisa: 'Rupees, like 5,600' },
    });
  });

  it('on a move, drops the last stage’s message unless staff wrote a new one', () => {
    expect(jobUpdate(job, 'AWAITING_PAYMENT', { ...form, price: '5,300' })).toMatchObject({ body: { message: null } });
    expect(
      jobUpdate(job, 'AWAITING_PAYMENT', { ...form, price: '5,300', message: 'Proof sent on WhatsApp' }),
    ).toMatchObject({ body: { message: 'Proof sent on WhatsApp' } });
  });
});

describe('the print-jobs board', () => {
  // Noon in Pakistan, 22 Dec.
  const now = new Date('2026-12-22T07:00:00Z');
  const job = (over: Partial<StaffPrintJobCard>): StaffPrintJobCard => ({
    id: 'j1',
    number: 2041,
    title: 'My Novel',
    status: 'RECEIVED',
    spec: { pages: 240, size: 'A5', binding: 'paperback', interior: 'bw', paper: '80w', finish: 'matte', copies: 20 },
    quotedPaisa: 504_000,
    finalPaisa: null,
    message: null,
    files: { interior: true, cover: false },
    createdAt: '2026-12-20T05:00:00Z',
    city: 'Lahore',
    customerName: 'Sana Malik',
    phone: '+923001234567',
    paidAt: null,
    updatedAt: '2026-12-20T05:00:00Z',
    ...over,
  });

  it('counts days in Pakistan', () => {
    expect(sinceDay('2026-12-22T01:00:00Z', now)).toBe('today');
    // 20:00 UTC on the 21st is already the 22nd in Pakistan.
    expect(sinceDay('2026-12-21T20:00:00Z', now)).toBe('today');
    expect(sinceDay('2026-12-21T05:00:00Z', now)).toBe('yesterday');
    expect(sinceDay('2026-12-17T05:00:00Z', now)).toBe('5 days ago');
  });

  it('names the book and says what each stage waits on', () => {
    expect(boardCard(job({}), now)).toEqual({
      book: 'A5 paperback · 20 copies',
      note: 'Files to check, sent 2 days ago',
      attention: true,
    });
    expect(boardCard(job({ files: { interior: false, cover: false } }), now)).toMatchObject({
      note: 'No file yet',
      attention: false,
    });
    expect(boardCard(job({ status: 'NEEDS_FIX', spec: { ...job({}).spec, size: '6x9', copies: 1 } }), now)).toEqual({
      book: '6 × 9 in paperback · 1 copy',
      note: 'Asked for a new file 2 days ago',
      attention: false,
    });
    expect(boardCard(job({ status: 'AWAITING_PAYMENT', finalPaisa: 530_000 }), now).note).toBe(
      'Rs 5,300 to pay, asked 2 days ago',
    );
    expect(boardCard(job({ status: 'PRINTING', paidAt: '2026-12-21T05:00:00Z' }), now).note).toBe('Paid yesterday');
    expect(boardCard(job({ status: 'SHIPPED', message: 'TCS, tracking 123' }), now).note).toBe('TCS, tracking 123');
    expect(boardCard(job({ status: 'SHIPPED' }), now).note).toBe('Sent 2 days ago');
  });
});
