import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BankAccountEditor } from './orders/bank-account-editor';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => {}, refresh: () => {}, push: () => {} }) }));

describe('the admin’s editors', () => {
  // Sent before the page's script runs, the bank account's number and IBAN would go into the address and the logs.
  it('can’t be sent before the page’s script runs', () => {
    expect(renderToStaticMarkup(<BankAccountEditor />)).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
  });
});
