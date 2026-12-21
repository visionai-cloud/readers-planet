import type { AccountOrderSummary } from '@rp/shared/account';
import type { Metadata } from 'next';
import Link from 'next/link';
import { OrderCard } from '@/components/store/account/order-card';
import { buttonVariants } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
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
      <h1 className="font-serif text-[30px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[40px]">Your orders</h1>
      {orders.length === 0 ? (
        <Empty className="border border-line bg-surface py-12">
          <EmptyHeader>
            <EmptyTitle className="text-lg font-bold">No orders yet</EmptyTitle>
            <EmptyDescription>
              Orders you place while signed in show up here, with where each has got to.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/books" className={buttonVariants()}>
              Browse books
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <nav aria-label="Show orders" className="-mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
            {ORDER_FILTERS.map(([key, label]) => (
              <Link
                key={key}
                href={key === 'all' ? ACCOUNT_HREF : `${ACCOUNT_HREF}?show=${key}`}
                aria-current={show === key ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-10 shrink-0 items-center rounded-full border border-input bg-surface px-4 text-sm font-semibold whitespace-nowrap hover:bg-soft',
                  show === key && 'border-ink bg-ink text-paper hover:bg-ink',
                )}
              >
                {label} ({count(key)})
              </Link>
            ))}
          </nav>
          {shown.length === 0 ? (
            <p className="rounded-[14px] border border-line bg-surface px-5 py-8 text-center text-ink-2">
              No orders here.
            </p>
          ) : (
            <div className="flex flex-col gap-5">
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
