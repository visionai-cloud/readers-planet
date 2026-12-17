import { describe, expect, it } from 'vitest';
import { ratesFromForm, ratesToForm } from './admin-print';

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
