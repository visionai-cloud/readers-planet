import { describe, expect, it } from 'vitest';
import { jobUpdate, ratesFromForm, ratesToForm } from './admin-print';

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
