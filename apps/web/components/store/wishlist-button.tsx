'use client';

import { HeartIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { signInHref, WISHLIST_HREF } from '@/lib/routes';
import { setWishlisted, useAccount } from '@/lib/use-account';
import { cn } from '@/lib/utils';
import { showToast } from './toast';

/**
 * The heart that keeps a book on the customer's wishlist. `overlay`: a round button on a cover's corner (cards).
 * `full`: a labelled button (the book page). Signed out, it leads to sign-in and back to this page.
 */
export function WishlistButton({
  slug,
  title,
  variant,
  className,
}: {
  slug: string;
  title: string;
  variant: 'overlay' | 'full';
  className?: string;
}) {
  const account = useAccount();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const on = account.wishlist.has(slug);
  const overlay = variant === 'overlay';
  const look = overlay
    ? 'inline-flex size-10 items-center justify-center rounded-full bg-surface/95 text-ink shadow-[0_1px_4px_rgb(23_32_51/0.25)] hover:bg-surface active:scale-[.94]'
    : 'inline-flex min-h-11 items-center gap-2 rounded-[10px] px-2 text-[15px] font-semibold hover:bg-soft';
  const heart = (
    <HeartIcon
      aria-hidden
      className={cn(overlay ? 'size-5' : 'size-[18px]', on && 'fill-bad text-bad')}
      strokeWidth={2}
    />
  );

  if (account.status !== 'signed-in') {
    return (
      <Link
        href={signInHref(pathname ?? '/')}
        aria-label={overlay ? `Save ${title} to wishlist` : undefined}
        className={cn(look, className)}
      >
        {heart}
        {!overlay && 'Save to wishlist'}
      </Link>
    );
  }

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    const res = await setWishlisted(slug, !on);
    setBusy(false);
    if (!res.ok) return showToast({ text: res.message, done: false });
    showToast(
      on
        ? { text: `Removed ${title} from your wishlist`, done: true }
        : {
            text: `Saved ${title} to your wishlist`,
            done: true,
            action: { label: 'View wishlist', href: WISHLIST_HREF },
          },
    );
  };

  return (
    <button
      type="button"
      // The heart alone keeps one name and says on or off; the labelled button says so in its words.
      aria-pressed={overlay ? on : undefined}
      aria-label={overlay ? `Save ${title} to wishlist` : undefined}
      onClick={toggle}
      className={cn(look, className)}
    >
      {heart}
      {!overlay && (on ? 'Saved to wishlist' : 'Save to wishlist')}
    </button>
  );
}
