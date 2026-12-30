import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { WishlistEmpty } from '@/components/store/account/wishlist-empty';
import { WishlistGrid } from '@/components/store/account/wishlist-grid';
import {
  KeepShownOnly,
  WishlistActions,
  WishlistHeading,
  WishlistShown,
} from '@/components/store/account/wishlist-parts';
import { Shelf } from '@/components/store/shelf';
import { buttonVariants } from '@/components/ui/button';
import { currentCustomer } from '@/lib/account-server';
import { getCards, getWorks, optional } from '@/lib/api';
import { GUEST_WISHLIST_COOKIE, parseGuestWishlist } from '@/lib/guest-wishlist';
import { booksHref, signInHref, WISHLIST_HREF } from '@/lib/routes';
import { siteUrl } from '@/lib/site';

export const metadata: Metadata = { title: 'Wishlist', robots: { index: false, follow: false } };

/**
 * The wishlist for anyone. A guest's is kept in their browser (a cookie, read here so the cards show at once), with
 * the way to keep it in an account; a signed-in customer goes to their account's. New releases are under it, with their
 * hearts, for a list still to be started.
 */
export default async function WishlistPage() {
  if (await currentCustomer()) redirect(WISHLIST_HREF);
  const slugs = parseGuestWishlist((await cookies()).get(GUEST_WISHLIST_COOKIE)?.value);
  const [items, fresh] = await Promise.all([
    getCards(slugs),
    optional(getWorks({ sort: 'newest', pageSize: 6, facets: false }), 'new releases'),
  ]);
  const keep = signInHref(WISHLIST_HREF);
  const list = (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 pt-5 lg:gap-6 lg:px-8 lg:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <WishlistHeading initial={items.length} />
        <WishlistActions cards={items} origin={siteUrl()} />
      </div>
      <section
        aria-labelledby="keep-it"
        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[14px] bg-soft px-5 py-4"
      >
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-0.5">
          <h2 id="keep-it" className="font-sans text-base font-bold">
            Saved on this device
          </h2>
          <p className="text-sm text-ink-2">
            Sign in or create an account to keep your wishlist for good, on your phone and computer alike. Clearing this
            browser’s data clears it.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href={keep} className={buttonVariants({ size: 'sm' })}>
            Sign in
          </Link>
          <Link href={`${keep}&mode=create`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Create account
          </Link>
        </div>
      </section>
      <WishlistGrid items={items} />
    </div>
  );
  const shown = items.map((b) => b.slug);
  return (
    <>
      <KeepShownOnly asked={slugs} shown={shown} />
      <WishlistShown
        slugs={shown}
        empty={
          <WishlistEmpty>
            <p className="mt-[18px] text-ink-3">
              Have an account?{' '}
              <Link href={keep} className={LINK}>
                Sign in
              </Link>{' '}
              to see your wishlist there, or{' '}
              <Link href={`${keep}&mode=create`} className={LINK}>
                create one
              </Link>
              .
            </p>
          </WishlistEmpty>
        }
      >
        {list}
      </WishlistShown>
      <Shelf
        id="shelf-new"
        title="New releases"
        note={items.length === 0 ? 'Tap a heart to try it' : undefined}
        href={booksHref({ sort: 'newest' })}
        books={fresh?.items ?? []}
        onBoards
      />
    </>
  );
}

const LINK = 'font-bold text-ink underline underline-offset-4 hover:decoration-2';
