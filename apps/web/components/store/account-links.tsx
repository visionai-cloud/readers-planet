'use client';

import { ChevronRightIcon, HeartIcon, TruckIcon, UserIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ACCOUNT_HREF, SAVED_HREF, SIGN_IN_HREF, signInHref } from '@/lib/routes';
import { useAccount } from '@/lib/use-account';

/** The desktop header's round buttons: an icon alone, named for screen readers and on hover. */
const LINK =
  'relative inline-flex size-11 items-center justify-center rounded-full border border-line-strong/60 bg-surface hover:bg-brand-soft active:scale-[.97]';

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Where the account link leads, and what it says. */
function useAccountLink() {
  const account = useAccount();
  const pathname = usePathname();
  // Signing in from a page comes back to it (not from the account pages, which lead to the account anyway).
  const back = pathname !== '/' && pathname !== SIGN_IN_HREF && !pathname.startsWith(ACCOUNT_HREF);
  return account.status === 'signed-in'
    ? { name: account.profile.name, href: ACCOUNT_HREF }
    : { name: null, href: back ? signInHref(pathname) : SIGN_IN_HREF };
}

/** Desktop: where an order is, by its number and phone. */
export function TrackLink() {
  return (
    <Link href="/track" aria-label="Track your order" title="Track your order" className={LINK}>
      <TruckIcon aria-hidden className="size-5" strokeWidth={1.8} />
    </Link>
  );
}

/**
 * Desktop: Sign in, or the customer's initial once signed in (to their account). Until the store knows (the page is the
 * same for everyone), it is Sign in: the sign-in page sends someone already signed in on to their account.
 */
export function AccountLink() {
  const { name, href } = useAccountLink();
  const label = name ? `Your account, ${name}` : 'Sign in';
  return (
    <Link href={href} aria-label={label} title={label} className={LINK}>
      {name ? (
        <span aria-hidden translate="no" className="text-base font-bold text-brand">
          {firstName(name).charAt(0).toUpperCase()}
        </span>
      ) : (
        <UserIcon aria-hidden className="size-5" strokeWidth={1.8} />
      )}
    </Link>
  );
}

/** Phones: the same link as a row at the top of the menu (category-menu.tsx), in words. */
export function AccountRow({ className, onClick }: { className?: string; onClick: () => void }) {
  const { name, href } = useAccountLink();
  return (
    <Link href={href} onClick={onClick} className={className}>
      <UserIcon aria-hidden className="size-5 shrink-0 text-brand" strokeWidth={1.8} />
      <span className="min-w-0 flex-1 truncate font-bold">
        {name ? `Your account, ${firstName(name)}` : 'Sign in or create an account'}
      </span>
      <ChevronRightIcon aria-hidden className="size-[18px] shrink-0 text-ink-3" />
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
      title="Wishlist"
      className={LINK}
    >
      <HeartIcon aria-hidden className="size-5" strokeWidth={1.8} />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-xs font-bold text-paper tabular-nums"
        >
          {count}
        </span>
      )}
    </Link>
  );
}
