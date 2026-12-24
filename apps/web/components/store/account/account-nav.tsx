'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { accountAuth } from '@/lib/account-client';
import { ACCOUNT_HREF, ADDRESSES_HREF, PRINT_JOBS_HREF, PROFILE_HREF, WISHLIST_HREF } from '@/lib/routes';
import { refreshAccount } from '@/lib/use-account';
import { cn } from '@/lib/utils';
import { useHydrated } from '@/lib/use-hydrated';

const LINKS = [
  [ACCOUNT_HREF, 'Orders'],
  [WISHLIST_HREF, 'Wishlist and alerts'],
  [ADDRESSES_HREF, 'Addresses'],
  [PRINT_JOBS_HREF, 'Print jobs'],
  [PROFILE_HREF, 'Profile'],
] as const;

const ITEM =
  'flex min-h-11 shrink-0 items-center rounded-[10px] px-3 text-[15px] font-medium whitespace-nowrap hover:bg-soft';

/**
 * The account's sections (design: AccountOrders.dc.html's side menu), and Sign out. Desktop: a column beside the
 * page. Phones: a row that scrolls sideways above it.
 */
export function AccountNav({ name, detail }: { name: string; detail: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  // A press before the page's script runs would do nothing, leaving a shared phone signed in.
  const hydrated = useHydrated();
  const [problem, setProblem] = useState<string | null>(null);

  // Signed out only once the shop says so: on a shared phone, "signed out" while still signed in would be worse than
  // an error.
  const signOut = async () => {
    setLeaving(true);
    setProblem(null);
    const res = await accountAuth('sign-out', {});
    if (!res.ok) {
      setLeaving(false);
      setProblem(`You’re still signed in. ${res.message}`);
      return;
    }
    await refreshAccount();
    router.replace('/');
    router.refresh();
  };

  return (
    <nav aria-label="Your account" className="flex min-w-0 flex-col gap-3 lg:gap-4">
      <div className="hidden flex-col gap-0.5 px-3 lg:flex">
        <span className="font-bold">{name}</span>
        <span className="truncate text-sm text-ink-3">{detail}</span>
      </div>
      <ul className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
        {LINKS.map(([href, label]) => {
          const current = href === ACCOUNT_HREF ? pathname === href : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? 'page' : undefined}
                className={cn(ITEM, current && 'bg-marigold-soft font-bold hover:bg-marigold-soft')}
              >
                {label}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={signOut}
            disabled={leaving || !hydrated}
            className={cn(ITEM, 'w-full text-left')}
          >
            {leaving ? 'Signing out…' : 'Sign out'}
          </button>
        </li>
      </ul>
      <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm font-semibold text-bad empty:hidden">
        {problem}
      </p>
    </nav>
  );
}
