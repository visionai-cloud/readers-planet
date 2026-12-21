'use client';

import { HeartIcon, UserIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ACCOUNT_HREF, SAVED_HREF, SIGN_IN_HREF, signInHref } from '@/lib/routes';
import { useAccount } from '@/lib/use-account';

const LINK =
  'relative inline-flex h-12 min-w-12 flex-col items-center justify-center gap-px rounded-[10px] px-1 text-[11px] font-bold hover:bg-soft active:scale-[.97] lg:min-h-11 lg:flex-row lg:gap-2 lg:px-2 lg:text-base lg:font-medium';

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * Sign in, or the customer's first name once signed in (to their account). Until the store knows (the page is the same
 * for everyone), it reads Sign in: the sign-in page sends someone already signed in on to their account.
 */
export function AccountLink() {
  const account = useAccount();
  const pathname = usePathname();
  const signedIn = account.status === 'signed-in';
  // Signing in from a page comes back to it (not from the account pages, which lead to the account anyway).
  const back = pathname !== '/' && pathname !== SIGN_IN_HREF && !pathname.startsWith(ACCOUNT_HREF);
  return (
    <Link
      href={signedIn ? ACCOUNT_HREF : back ? signInHref(pathname) : SIGN_IN_HREF}
      aria-label={signedIn ? `Your account, ${account.profile.name}` : undefined}
      className={LINK}
    >
      <UserIcon aria-hidden className="size-[22px]" strokeWidth={1.8} />
      <span className="max-w-[9rem] truncate">
        {signedIn ? (
          <>
            <span className="lg:hidden">Account</span>
            <span className="hidden lg:inline">{firstName(account.profile.name)}</span>
          </>
        ) : (
          'Sign in'
        )}
      </span>
    </Link>
  );
}

/** Desktop: Wishlist, with how many books are on it (in the account, or a guest's in this browser). */
export function WishlistLink() {
  const account = useAccount();
  const count = account.status === 'signed-in' ? account.profile.wishlistCount : account.wishlist.size;
  return (
    <Link
      href={SAVED_HREF}
      aria-label={count ? `Wishlist, ${count === 1 ? '1 book' : `${count} books`}` : 'Wishlist'}
      className={LINK}
    >
      <HeartIcon aria-hidden className="size-5" strokeWidth={1.8} />
      Wishlist
      {count > 0 && (
        <span
          aria-hidden
          className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-ink px-1.5 text-xs font-bold tabular-nums text-paper"
        >
          {count}
        </span>
      )}
    </Link>
  );
}
