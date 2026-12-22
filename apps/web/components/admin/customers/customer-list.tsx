'use client';

import { formatPakistaniMobile, formatPKR } from '@rp/shared';
import type { AdminCustomer } from '@rp/shared/admin-customers';
import { mustPayFirst, PREPAY_AFTER_REFUSALS } from '@rp/shared/checkout';
import Link from 'next/link';
import { createContext, use, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/admin/badge';
import { buttonVariants } from '@/components/ui/button';
import { customerDay, customerOrdersHref, customerOrdersLine, whatsappChatHref } from '@/lib/admin-customers';
import { useHydrated } from '@/lib/use-hydrated';
import { cn } from '@/lib/utils';

// The customers list and the chosen customer's panel beside it (design: admin/customers.html). The choice stays on the
// page: no phone number goes into the address.

const PANEL = 'customer-panel';

const Selection = createContext<{
  chosen: AdminCustomer | null;
  choose: (phone: string) => void;
}>({ chosen: null, choose: () => {} });

export function CustomerSelection({ items, children }: { items: AdminCustomer[]; children: React.ReactNode }) {
  const [phone, setPhone] = useState<string | null>(null);
  const chosen = items.find((c) => c.phone === phone) ?? null;
  return <Selection value={{ chosen, choose: setPhone }}>{children}</Selection>;
}

export function CustomerTable({ items }: { items: AdminCustomer[] }) {
  const { chosen, choose } = use(Selection);
  const hydrated = useHydrated();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="border-y border-line bg-[#f7f8fa] text-xs text-ink-2">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-bold">
              Customer
            </th>
            <th scope="col" className="px-3 py-2.5 font-bold">
              City
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">
              Orders
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">
              Spent
            </th>
            <th scope="col" className="px-3 py-2.5 font-bold">
              Refused
            </th>
            <th scope="col" className="px-3 py-2.5 font-bold">
              Account
            </th>
            <th scope="col" className="px-4 py-2.5 font-bold">
              Last order
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((c) => {
            const current = chosen?.phone === c.phone;
            return (
              <tr
                key={c.phone}
                className={cn(
                  'border-b border-line align-top last:border-b-0',
                  current && 'bg-marigold-soft/50 shadow-[inset_3px_0_0_var(--color-marigold)]',
                )}
              >
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => choose(c.phone)}
                    disabled={!hydrated}
                    aria-pressed={current}
                    aria-controls={PANEL}
                    className="text-left font-semibold break-words underline underline-offset-2 disabled:no-underline"
                  >
                    {c.name}
                  </button>
                  <span className="block text-xs text-ink-3 tabular-nums">{formatPakistaniMobile(c.phone)}</span>
                </td>
                <td className="px-3 py-3">{c.city}</td>
                <td className="px-3 py-3 text-right tabular-nums">{c.orders}</td>
                <td className="px-3 py-3 text-right font-bold whitespace-nowrap tabular-nums">
                  {formatPKR(c.spentPaisa)}
                </td>
                <td className="px-3 py-3">
                  {c.refused > 0 ? (
                    <span className="flex flex-wrap gap-1">
                      <Badge tone="bad">{c.refused} refused</Badge>
                      {mustPayFirst(c.refused) && <Badge tone="bad">Prepay only</Badge>}
                    </span>
                  ) : (
                    <span className="text-ink-3">None</span>
                  )}
                </td>
                <td className="px-3 py-3">{c.account ? 'Account' : <span className="text-ink-3">Guest</span>}</td>
                <td className="px-4 py-3 whitespace-nowrap">{customerDay(c.lastOrderAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The chosen customer in full, with a WhatsApp chat and their orders. Until one is chosen, a hint (wide screens). */
export function CustomerPanel() {
  const { chosen: c } = use(Selection);
  const heading = useRef<HTMLHeadingElement>(null);
  // Choosing a customer takes keyboard and screen reader users (and phones, where the panel is below) to it.
  useEffect(() => {
    if (c) heading.current?.focus();
  }, [c]);
  return (
    <aside
      id={PANEL}
      aria-label="Customer details"
      className={cn(
        'flex-col gap-4 rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-4 lg:flex',
        c ? 'flex' : 'hidden',
      )}
    >
      {!c ? (
        <p className="text-sm text-ink-3">Choose a customer to see their orders, spend and account.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <h2 ref={heading} tabIndex={-1} className="font-serif text-xl font-bold break-words outline-none">
              {c.name}
            </h2>
            {c.refused > 0 && <Badge tone="bad">{c.refused} refused</Badge>}
            {mustPayFirst(c.refused) && <Badge tone="bad">Prepay only</Badge>}
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
            <dt className="text-ink-3">Phone</dt>
            <dd className="tabular-nums">{formatPakistaniMobile(c.phone)}</dd>
            <dt className="text-ink-3">City</dt>
            <dd>{c.city}</dd>
            <dt className="text-ink-3">First order</dt>
            <dd>{customerDay(c.firstOrderAt)}</dd>
            <dt className="text-ink-3">Orders</dt>
            <dd>{customerOrdersLine(c)}</dd>
            <dt className="text-ink-3">Spent</dt>
            <dd>
              <span className="font-bold tabular-nums">{formatPKR(c.spentPaisa)}</span>
              <span className="block text-xs text-ink-3">on delivered orders</span>
            </dd>
            <dt className="text-ink-3">Payment</dt>
            <dd>
              {mustPayFirst(c.refused) ? (
                <>
                  Prepay only: no cash on delivery
                  <span className="block text-xs text-ink-3">
                    Set by itself after {PREPAY_AFTER_REFUSALS} refused parcels. Checkout offers bank transfer.
                  </span>
                </>
              ) : (
                'Cash on delivery or bank transfer'
              )}
            </dd>
            <dt className="text-ink-3">Account</dt>
            <dd>{c.account ? 'Has an account' : 'Guest, no account'}</dd>
            {c.email && (
              <>
                <dt className="text-ink-3">Email</dt>
                <dd className="break-all">{c.email}</dd>
              </>
            )}
          </dl>
          <div className="flex flex-wrap gap-2">
            <a
              href={whatsappChatHref(c.phone)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              WhatsApp<span className="sr-only"> {c.name} (opens in a new tab)</span>
            </a>
            <Link href={customerOrdersHref(c)} className={buttonVariants({ size: 'sm' })}>
              View orders<span className="sr-only"> from {c.name}</span>
            </Link>
          </div>
        </>
      )}
    </aside>
  );
}
