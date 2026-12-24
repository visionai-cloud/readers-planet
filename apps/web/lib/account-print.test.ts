import { describe, expect, it } from 'vitest';
import { printJobAction, printJobBadge, printJobPrice } from './account-print';

describe('a print job in the account', () => {
  it('says where it has got to, in the customer’s words, coloured by what it needs from them', () => {
    expect(printJobBadge('RECEIVED')).toEqual({ label: 'Checking your files', tone: 'info' });
    expect(printJobBadge('NEEDS_FIX')).toEqual({ label: 'A file needs fixing', tone: 'bad' });
    expect(printJobBadge('AWAITING_PAYMENT')).toEqual({ label: 'Ready to pay', tone: 'warn' });
    expect(printJobBadge('PRINTING')).toEqual({ label: 'Printing', tone: 'info' });
    expect(printJobBadge('SHIPPED')).toEqual({ label: 'On its way', tone: 'info' });
    expect(printJobBadge('DELIVERED')).toEqual({ label: 'Delivered', tone: 'ok' });
    expect(printJobBadge('CANCELLED')).toEqual({ label: 'Cancelled', tone: 'neutral' });
  });

  it('gives the price once staff set it, and the quote before', () => {
    expect(printJobPrice({ pricePaisa: 504_000, priceFinal: false })).toBe('Quote Rs 5,040');
    expect(printJobPrice({ pricePaisa: 60_000, priceFinal: true })).toBe('Price Rs 600');
  });

  it('offers what the job needs next from the customer', () => {
    expect(printJobAction('NEEDS_FIX')).toBe('Send a new file');
    expect(printJobAction('AWAITING_PAYMENT')).toBe('See how to pay');
    expect(printJobAction('PRINTING')).toBe('See this job');
  });
});
