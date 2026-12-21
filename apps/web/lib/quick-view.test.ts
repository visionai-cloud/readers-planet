import type { WorkDetail } from '@rp/shared/catalog';
import { describe, expect, it } from 'vitest';
import { quickChoices } from './quick-view';

type Edition = WorkDetail['editions'][number];
const edition = (id: string, over: Partial<Edition>): Edition =>
  ({
    id,
    format: 'PAPERBACK',
    languageCode: 'en',
    coverPath: null,
    isDefault: false,
    price: { pricePaisa: 109_500 },
    availability: { state: 'in_stock', canBuy: true },
    ...over,
  }) as Edition;

describe('quickChoices', () => {
  it('lists the editions with their price, the one asked for first chosen, ones that can be bought before others', () => {
    const work = {
      editions: [
        edition('hb', { format: 'HARDCOVER', price: { pricePaisa: 320_000 } }),
        edition('pb', { isDefault: true }),
        edition('gone', { format: 'BOX_SET', availability: { state: 'unavailable', canBuy: false } }),
        edition('ur', { languageCode: 'ur', price: { pricePaisa: 85_000 } }),
      ],
    } as WorkDetail;
    const { choices, chosen } = quickChoices(work, 'hb');
    expect(choices.map((c) => [c.id, c.label])).toEqual([
      ['pb', 'Paperback, English · Rs 1,095'],
      ['hb', 'Hardcover, English · Rs 3,200'],
      ['ur', 'Paperback, Urdu · Rs 850'],
      ['gone', 'Box set, English · Rs 1,095'],
    ]);
    expect(chosen.id).toBe('hb');
  });

  it('chooses the default edition when the one asked for isn’t there', () => {
    const work = { editions: [edition('a', {}), edition('b', { isDefault: true })] } as WorkDetail;
    expect(quickChoices(work, 'missing').chosen.id).toBe('b');
    expect(quickChoices(work, undefined).chosen.id).toBe('b');
  });
});
