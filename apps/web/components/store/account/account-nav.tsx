'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { accountAuth } from '@/lib/account-client';
import { ACCOUNT_HREF, ADDRESSES_HREF, PRINT_JOBS_HREF, PROFILE_HREF, WISHLIST_HREF } from '@/lib/routes';
import { refreshAccount } from '@/lib/use-account';
import { useHydrated } from '@/lib/use-hydrated';
import styles from './account-nav.module.css';
import { ReaderCard } from './reader-card';

const LINKS = [
  [ACCOUNT_HREF, 'Orders'],
  [WISHLIST_HREF, 'Wishlist and alerts'],
  [ADDRESSES_HREF, 'Addresses'],
  [PRINT_JOBS_HREF, 'Print jobs'],
  [PROFILE_HREF, 'Profile'],
] as const;

/** How far each book is pushed into the pile, and how much shorter it is: none lies quite like the next. */
const LIES = [
  [0, 6],
  [9, 0],
  [3, 14],
  [12, 3],
  [5, 9],
] as const;

/**
 * The account's menu and Sign out. Desktop: the customer's reader's card, and under it a pile of books, a spine for each
 * section, the open one red and pulled out. Phones: a row of buttons that slides sideways, above the page.
 */
export function AccountNav({ name, detail }: { name: string; detail: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  // Phones: the row slides to the page that is open, so it isn't off the screen's edge.
  const row = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const open = row.current?.querySelector<HTMLElement>('[aria-current]');
    if (row.current && open)
      row.current.scrollLeft = open.offsetLeft - (row.current.clientWidth - open.offsetWidth) / 2;
  }, [pathname]);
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

  const signOutButton = (className: string | undefined) => (
    <button type="button" onClick={signOut} disabled={leaving || !hydrated} className={className}>
      {leaving ? 'Signing out…' : 'Sign out'}
    </button>
  );

  return (
    <nav aria-label="Your account" className="flex min-w-0 flex-col gap-3 lg:gap-0">
      <ReaderCard
        small
        rows={[
          { label: 'Name', value: name },
          { label: 'Contact', value: detail },
        ]}
        className="hidden lg:mr-3 lg:mb-7 lg:block"
      />
      <ul ref={row} className={styles.pile}>
        {LINKS.map(([href, label], i) => {
          const current = href === ACCOUNT_HREF ? pathname === href : pathname.startsWith(href);
          const [into, shorter] = LIES[i]!;
          return (
            <li key={href} style={{ '--in': `${into}px`, '--out': `${shorter}px` } as CSSProperties}>
              <Link href={href} aria-current={current ? 'page' : undefined} className={styles.book}>
                {label}
              </Link>
            </li>
          );
        })}
        {/* Phones: at the end of the row. */}
        <li className="lg:hidden">{signOutButton(styles.book)}</li>
      </ul>
      <div aria-hidden className="board mt-[-3px] hidden lg:block" />
      <div className="mt-4 hidden lg:block">
        {signOutButton(
          'inline-flex min-h-11 items-center font-bold underline underline-offset-4 hover:decoration-2 disabled:opacity-60',
        )}
      </div>
      <p role="alert" className="rounded-2xl bg-bad-soft px-4 py-3 font-semibold text-bad empty:hidden lg:mt-3">
        {problem}
      </p>
    </nav>
  );
}
