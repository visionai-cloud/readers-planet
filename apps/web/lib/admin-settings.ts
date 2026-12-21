import type { BadgeTone } from './admin-orders';

export interface PaymentRow {
  method: string;
  status: { label: string; tone: BadgeTone };
  details: string;
  /** Where staff change it, when the admin can. */
  link?: { href: string; label: string };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The settings page's Payments table (design: admin settings.html): each way to pay and whether the store offers it
 * now, from the delivery zones (cash on delivery) and the bank accounts (bank transfer). JazzCash and Easypaisa wait
 * for merchant accounts; cards are after launch (docs/ARCHITECTURE.md §2).
 */
export function paymentRows({
  zones,
  accounts,
}: {
  zones: { codAllowed: boolean }[];
  accounts: { isActive: boolean }[];
}): PaymentRow[] {
  const codZones = zones.filter((z) => z.codAllowed).length;
  const active = accounts.filter((a) => a.isActive).length;
  const waiting = { status: { label: 'Not yet', tone: 'neutral' as const }, details: 'Waits for the merchant account' };
  return [
    {
      method: 'Cash on delivery',
      ...(codZones > 0
        ? { status: { label: 'On', tone: 'ok' }, details: `Taken in ${codZones} of ${zones.length} delivery zones` }
        : {
            status: { label: 'Off', tone: 'bad' },
            details: zones.length ? 'No delivery zone takes it' : 'No delivery zones yet',
          }),
      link: { href: '/admin/delivery-zones', label: 'Delivery zones' },
    },
    {
      method: 'Bank transfer',
      ...(active > 0
        ? {
            status: { label: 'On', tone: 'ok' },
            details: `${plural(active, 'account', 'accounts')} shown at checkout · receipt upload required`,
          }
        : { status: { label: 'Off', tone: 'warn' }, details: 'Add an account to offer it' }),
      link: { href: '/admin/bank-accounts', label: 'Bank accounts' },
    },
    { method: 'JazzCash', ...waiting },
    { method: 'Easypaisa', ...waiting },
    {
      method: 'Debit and credit cards',
      status: { label: 'Not in v1', tone: 'neutral' },
      details: 'After launch, with a card payment gateway',
    },
  ];
}
