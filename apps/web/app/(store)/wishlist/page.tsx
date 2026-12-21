import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  WishlistActions,
  WishlistEmptied,
  WishlistHeading,
  WishlistItem,
} from '@/components/store/account/wishlist-parts';
import { BookCard } from '@/components/store/book-card';
import { buttonVariants } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { currentCustomer } from '@/lib/account-server';
import { getCards } from '@/lib/api';
import { GUEST_WISHLIST_COOKIE, parseGuestWishlist } from '@/lib/guest-wishlist';
import { signInHref, WISHLIST_HREF } from '@/lib/routes';
import { siteUrl } from '@/lib/site';

export const metadata: Metadata = { title: 'Wishlist', robots: { index: false, follow: false } };

/**
 * The wishlist for anyone. A guest's is kept in their browser (a cookie, read here so the cards show at once), with
 * the way to keep it in an account; a signed-in customer goes to their account's.
 */
export default async function WishlistPage() {
  if (await currentCustomer()) redirect(WISHLIST_HREF);
  const slugs = parseGuestWishlist((await cookies()).get(GUEST_WISHLIST_COOKIE)?.value);
  const items = await getCards(slugs);
  const keep = signInHref(WISHLIST_HREF);
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 pt-5 pb-12 lg:gap-6 lg:px-8 lg:pt-10 lg:pb-20">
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
      {items.length === 0 ? (
        <Empty className="border border-line bg-surface py-12">
          <EmptyHeader>
            <EmptyTitle className="text-lg font-bold">Your wishlist is empty</EmptyTitle>
            <EmptyDescription>Tap the heart on any book to keep it here for later.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/books" className={buttonVariants()}>
              Browse books
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] lg:gap-x-6 lg:gap-y-9">
            {items.map((book, i) => (
              <WishlistItem key={book.slug} slug={book.slug}>
                <BookCard book={book} eager={i < 4} />
              </WishlistItem>
            ))}
          </ul>
          <WishlistEmptied />
        </>
      )}
    </div>
  );
}
