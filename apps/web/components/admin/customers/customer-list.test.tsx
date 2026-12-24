import type { AdminCustomer } from '@rp/shared/admin-customers';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CustomerTable } from './customer-list';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const customer = (over: Partial<AdminCustomer>): AdminCustomer => ({
  phone: '+923002220002',
  name: 'Sana Iqbal',
  city: 'Multan',
  email: null,
  account: false,
  orders: 1,
  delivered: 1,
  refused: 0,
  cancelled: 0,
  spentPaisa: 100_000,
  firstOrderAt: '2026-12-03T10:00:00.000Z',
  lastOrderAt: '2026-12-03T10:00:00.000Z',
  prepay: { on: false, staff: null },
  note: null,
  ...over,
});
const text = (c: AdminCustomer) => renderToStaticMarkup(<CustomerTable items={[c]} />).replace(/<[^>]+>/g, ' ');

describe('CustomerTable', () => {
  it('marks a number staff put on prepay, though no parcel came back', () => {
    const staffOn = customer({
      prepay: { on: true, staff: { choice: 'on', by: 'Ayesha', at: '2026-12-23T10:00:00Z' } },
    });
    expect(text(staffOn)).toContain('Prepay only');
    expect(text(staffOn)).not.toContain('None');
    expect(text(customer({}))).toContain('None');
    expect(text(customer({ refused: 2, prepay: { on: true, staff: null } }))).toMatch(/2 refused\s+Prepay only/);
  });
});
