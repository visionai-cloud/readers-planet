import type { Wishlist } from '@rp/shared/account';
import type { Metadata } from 'next';
import { WishlistActions, WishlistHeading } from '@/components/store/account/wishlist-parts';
import { WishlistGrid } from '@/components/store/account/wishlist-grid';
import { accountGet } from '@/lib/account-server';
import { WISHLIST_HREF } from '@/lib/routes';
import { siteUrl } from '@/lib/site';

export const metadata: Metadata = { title: 'Wishlist', robots: { index: false, follow: false } };

/**
 * The books the customer keeps for later (design: Wishlist.dc.html), newest first, as cards with their price and
 * stock. Back-in-stock alerts wait for automatic messages.
 */
export default async function WishlistPage() {
  const { items } = await accountGet<Wishlist>('/wishlist', WISHLIST_HREF);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <WishlistHeading initial={items.length} />
        <WishlistActions cards={items} origin={siteUrl()} />
      </div>
      <WishlistGrid items={items} />
    </>
  );
}
