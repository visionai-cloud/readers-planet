'use client';

import { HeartIcon } from 'lucide-react';
import { useState } from 'react';
import { SAVED_HREF } from '@/lib/routes';
import { setWishlisted, useAccount } from '@/lib/use-account';
import { useHydrated } from '@/lib/use-hydrated';
import { cn } from '@/lib/utils';
import { showToast } from './toast';

/**
 * The heart that keeps a book on the wishlist: the account's when signed in, else this browser's (taken into the
 * account on sign-in). `overlay`: a round button on a cover's corner (cards). `full`: a labelled button (book page).
 */
export function WishlistButton({
  slug,
  title,
  variant,
  className,
}: {
  slug: string;
  title: string;
  variant: 'overlay' | 'icon' | 'full';
  className?: string;
}) {
  const account = useAccount();
  const hydrated = useHydrated();
  const [busy, setBusy] = useState(false);
  const on = account.wishlist.has(slug);
  // The heart alone: on a cover's corner (overlay), or a square beside Add to cart (icon, in Quick view).
  const overlay = variant !== 'full';
  const look =
    variant === 'overlay'
      ? 'inline-flex size-10 items-center justify-center rounded-full bg-surface/95 text-ink shadow-[0_1px_4px_rgb(23_32_51/0.25)] hover:bg-surface active:scale-[.94]'
      : variant === 'icon'
        ? 'inline-flex size-[52px] shrink-0 items-center justify-center rounded-[10px] border-[1.5px] border-ink bg-surface text-ink hover:bg-soft active:scale-[.96]'
        : 'inline-flex min-h-11 items-center gap-2 rounded-[10px] px-2 text-[15px] font-semibold hover:bg-soft';
  const heart = (
    <HeartIcon
      aria-hidden
      className={cn(overlay ? 'size-5' : 'size-[18px]', on && 'fill-bad text-bad')}
      strokeWidth={2}
    />
  );

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    // `on` is whether it was saved before this press.
    const saving = !on;
    const res = await setWishlisted(slug, saving);
    setBusy(false);
    if (!res.ok) return showToast({ text: res.message, done: false });
    if (saving) {
      showToast({
        // A guest's is kept in this browser until they sign in: said, so it isn't a surprise on another device.
        text: res.guest ? `Saved ${title} on this device` : `Saved ${title} to your wishlist`,
        done: true,
        action: { label: 'View wishlist', href: SAVED_HREF },
      });
    } else {
      showToast({ text: `Removed ${title} from your wishlist`, done: true });
    }
  };

  return (
    <button
      type="button"
      // The heart alone keeps one name and says on or off; the labelled button says so in its words.
      aria-pressed={overlay ? on : undefined}
      aria-label={overlay ? `Save ${title} to wishlist` : undefined}
      onClick={toggle}
      // Before the page's script runs a press would do nothing; before the account has loaded the heart can't tell
      // whether the book is saved (a press would save it again rather than remove it): it waits for both.
      disabled={!hydrated || account.status === 'loading'}
      className={cn(look, className)}
    >
      {heart}
      {!overlay && (on ? 'Saved to wishlist' : 'Save to wishlist')}
    </button>
  );
}
