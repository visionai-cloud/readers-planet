import type { AdminOrderList } from '@rp/shared/admin-orders';
import { ExternalLinkIcon, SearchIcon } from 'lucide-react';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { AdminMenu, AdminSidebar } from '@/components/admin/admin-nav';
import { SignOutButton } from '@/components/admin/sign-out-button';
import { Forbidden, Unavailable } from '@/components/admin/status-pages';
import type { AdminCounts } from '@/lib/admin-nav';
import { adminGet, currentStaff } from '@/lib/admin-session';
import { optional } from '@/lib/api';

const today = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Karachi',
});

/** What is waiting, for the sidebar's counts; none when the API can't say (the links still work). */
async function waiting(): Promise<AdminCounts | null> {
  const [orders, requests, print] = await Promise.all([
    optional(adminGet<AdminOrderList['counts']>('v1/admin/orders/counts'), 'order counts'),
    optional(
      adminGet<{ counts: Record<'NEW' | 'FOUND' | 'UNAVAILABLE', number> }>('v1/admin/book-requests?status=NEW'),
      'book request counts',
    ),
    optional(adminGet<{ counts: Record<string, number> }>('v1/admin/print/jobs?status=RECEIVED'), 'print job counts'),
  ]);
  if (!orders) return null;
  return { ...orders, newRequests: requests?.counts.NEW ?? 0, printToCheck: print?.counts.RECEIVED ?? 0 };
}

/**
 * Every admin page: the API's answer for this request (sign-in, set-up, staff only), then the admin's frame (design:
 * design/admin/*.html): the dark sidebar on desktop (a drawer on phones) and a top bar with order search and the way
 * to the store.
 */
export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  const { route, staff } = await currentStaff();
  if (route.kind === 'redirect') redirect(route.to);
  if (route.kind === 'forbidden') return <Forbidden />;
  if (route.kind === 'unavailable' || !staff) return <Unavailable />;
  const counts = await waiting();
  const footer = (
    <div className="flex flex-col gap-2">
      <span className="font-semibold text-surface">{staff.name}</span>
      <SignOutButton />
    </div>
  );

  return (
    <div className="flex min-h-svh bg-admin-bg">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-surface px-4 py-3 font-bold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <Suspense>
        <AdminSidebar counts={counts} footer={footer} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-[60px] items-center gap-3 border-b border-line bg-surface px-4 lg:gap-4 lg:px-7">
          <Suspense>
            <AdminMenu counts={counts} footer={footer} />
          </Suspense>
          <form role="search" action="/admin/orders" className="relative max-w-[460px] min-w-0 flex-1">
            <input type="hidden" name="view" value="all" />
            <label htmlFor="admin-q" className="sr-only">
              Find an order
            </label>
            <SearchIcon
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
            />
            <input
              id="admin-q"
              name="q"
              type="search"
              placeholder="Order number, name or phone…"
              spellCheck={false}
              className="h-11 w-full rounded-lg border border-input bg-admin-bg pr-3 pl-9 text-base lg:h-[38px] lg:text-sm"
            />
          </form>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex h-[38px] shrink-0 items-center gap-2 rounded-lg border border-line-strong px-3.5 text-sm font-bold hover:border-ink"
          >
            View store
            <span className="sr-only"> (opens in a new tab)</span>
            <ExternalLinkIcon aria-hidden className="size-3.5" />
          </a>
          <span className="hidden text-sm text-ink-3 sm:inline">{today.format(new Date())}</span>
        </header>
        <main id="main" tabIndex={-1} className="w-full max-w-[1280px] px-4 py-6 lg:px-7 lg:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
