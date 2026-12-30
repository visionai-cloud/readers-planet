import type { AccountOrderSummary } from '@rp/shared/account';
import type { Metadata } from 'next';
import { AccountTitle } from '@/components/store/account/account-section';
import Link from 'next/link';
import order from '@/assets/art/step-order.webp';
import { AccountEmpty } from '@/components/store/account/account-empty';
import { OrderCard } from '@/components/store/account/order-card';
import { buttonVariants } from '@/components/ui/button';
import { ORDER_FILTERS, orderGroup, parseOrderFilter } from '@/lib/account';
import { accountGet } from '@/lib/account-server';
import { ACCOUNT_HREF } from '@/lib/routes';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Your orders', robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ show?: string | string[] }> };

/** The customer's orders, newest first, filtered by where they have got to (design: AccountOrders.dc.html). */
export default async function AccountOrdersPage({ searchParams }: Props) {
  const show = parseOrderFilter((await searchParams).show);
  const { orders } = await accountGet<{ orders: AccountOrderSummary[] }>('/orders', ACCOUNT_HREF);
  const count = (key: string) => (key === 'all' ? orders.length : orders.filter((o) => orderGroup(o) === key).length);
  const shown = show === 'all' ? orders : orders.filter((o) => orderGroup(o) === show);

  return (
    <>
      <AccountTitle>Your orders</AccountTitle>
      {orders.length === 0 ? (
        <AccountEmpty
          drawing={order}
          title="No orders yet"
          text="Orders you place while signed in show up here, with where each has got to."
        >
          <Link href="/books" className={buttonVariants()}>
            Browse books
          </Link>
        </AccountEmpty>
      ) : (
        <>
          <nav aria-label="Show orders" className="-mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
            {ORDER_FILTERS.map(([key, label]) => (
              <Link
                key={key}
                href={key === 'all' ? ACCOUNT_HREF : `${ACCOUNT_HREF}?show=${key}`}
                aria-current={show === key ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 shrink-0 items-center rounded-full border border-line-strong/50 bg-soft px-4 text-[15px] font-semibold whitespace-nowrap hover:bg-brand-soft',
                  show === key &&
                    'border-brand bg-surface text-brand-ink shadow-[inset_0_0_0_1px_var(--color-brand)] hover:bg-surface',
                )}
              >
                {label} ({count(key)})
              </Link>
            ))}
          </nav>
          {shown.length === 0 ? (
            <p className="rounded-3xl bg-soft px-6 py-10 text-center text-ink-3">No orders here.</p>
          ) : (
            <div className="flex flex-col gap-8 lg:gap-9">
              {shown.map((o) => (
                <OrderCard key={o.number} order={o} />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
