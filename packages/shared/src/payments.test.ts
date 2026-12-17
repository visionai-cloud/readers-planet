import { describe, expect, it } from 'vitest';
import { bankAccountInputSchema, payDeadline, PAY_WITHIN_HOURS, receiptProblem } from './payments';

describe('a bank account', () => {
  const account = {
    accountTitle: ' Readers Planet ',
    bankName: 'Sample Bank',
    accountNumber: '0123 4567 8901',
    iban: 'pk36 scbl 0000 0011 2345 6702',
    isActive: true,
  };

  it('is trimmed, and its IBAN stored in one form', () => {
    expect(bankAccountInputSchema.parse(account)).toEqual({
      accountTitle: 'Readers Planet',
      bankName: 'Sample Bank',
      accountNumber: '0123 4567 8901',
      iban: 'PK36SCBL0000001123456702',
      isActive: true,
      sortOrder: 0,
    });
    expect(bankAccountInputSchema.parse({ ...account, iban: '' }).iban).toBeNull();
  });

  it('says what is wrong with an account number or an IBAN', () => {
    const result = bankAccountInputSchema.safeParse({ ...account, accountNumber: 'abc', iban: 'PK36 1234' });
    expect(result.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['accountNumber', 'Enter the account number: digits, with spaces or dashes if you like'],
      ['iban', 'Enter a Pakistani IBAN: PK, 2 digits, 4 letters for the bank, 16 digits'],
    ]);
  });
});

describe('receiptProblem', () => {
  it('takes a photo or PDF of the receipt, up to 5 MB, and says what is wrong otherwise', () => {
    expect(receiptProblem({ type: 'image/jpeg', size: 400_000 })).toBeNull();
    expect(receiptProblem({ type: 'application/pdf', size: 400_000 })).toBeNull();
    expect(receiptProblem({ type: '', size: 400_000 })).toBeNull();
    expect(receiptProblem({ type: 'image/heic', size: 400_000 })).toBe(
      'Choose a photo (JPEG, PNG or WebP) or a PDF of the receipt. On an iPhone, take a screenshot of it.',
    );
    expect(receiptProblem({ type: 'image/png', size: 6 * 1024 * 1024 })).toBe(
      'The receipt can be up to 5 MB. Take a screenshot of it instead.',
    );
  });
});

describe('payDeadline', () => {
  const placed = new Date('2026-12-17T10:00:00.000Z');

  it('gives the customer 48 hours to pay', () => {
    expect(PAY_WITHIN_HOURS).toBe(48);
    expect(payDeadline(placed)).toEqual(new Date('2026-12-19T10:00:00.000Z'));
  });

  it('counts from a rejected receipt the same way, giving the full time again', () => {
    expect(payDeadline(new Date('2026-12-18T09:30:00.000Z'))).toEqual(new Date('2026-12-20T09:30:00.000Z'));
  });
});
