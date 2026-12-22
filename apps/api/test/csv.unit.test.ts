import { describe, expect, it } from 'vitest';
import { toCsv } from '../src/orders/csv';

describe('toCsv', () => {
  it('writes rows for Excel: a byte order mark, CRLF lines, quotes only where needed', () => {
    expect(
      toCsv([
        ['Order', 'Customer', 'Total (Rs)'],
        ['RP-10001', 'Khan, Ayesha', 1245],
        ['RP-10002', 'She said "hi"\nthen left', null],
      ]),
    ).toBe('﻿Order,Customer,Total (Rs)\r\nRP-10001,"Khan, Ayesha",1245\r\nRP-10002,"She said ""hi""\nthen left",\r\n');
  });

  it('keeps text a spreadsheet would run as a formula as plain text', () => {
    expect(toCsv([['=HYPERLINK("x")', '+92300', '-1', '@sum', 'ok']])).toBe(
      '﻿"\'=HYPERLINK(""x"")",\'+92300,\'-1,\'@sum,ok\r\n',
    );
    // Numbers are numbers.
    expect(toCsv([[-5]])).toBe('﻿-5\r\n');
  });

  it('keeps Urdu as it is', () => {
    expect(toCsv([['عمیرہ احمد']])).toBe('﻿عمیرہ احمد\r\n');
  });
});
