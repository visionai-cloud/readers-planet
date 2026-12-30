import type { Wishlist } from '@rp/shared/account';
import type { AccountAlert } from '@rp/shared/alerts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertList } from '@/components/store/account/alert-list';
import { WishlistEmpty } from '@/components/store/account/wishlist-empty';
import { WishlistGrid } from '@/components/store/account/wishlist-grid';
import { WishlistActions, WishlistHeading, WishlistShown } from '@/components/store/account/wishlist-parts';
import { accountGet } from '@/lib/account-server';
import { PROFILE_HREF, WISHLIST_HREF } from '@/lib/routes';
import { siteUrl } from '@/lib/site';

export const metadata: Metadata = { title: 'Wishlist and alerts', robots: { index: false, follow: false } };

/**
 * The books the customer keeps for later (design: Wishlist.dc.html), newest first, as cards with their price and
 * stock; then their alerts (back in stock, a lower price, new books by an author), each with Stop.
 */
export default async function WishlistPage() {
  const [{ items }, { alerts }] = await Promise.all([
    accountGet<Wishlist>('/wishlist', WISHLIST_HREF),
    accountGet<{ alerts: AccountAlert[] }>('/alerts', WISHLIST_HREF),
  ]);
  return (
    <>
      <WishlistShown slugs={items.map((b) => b.slug)} empty={<WishlistEmpty inset />}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <WishlistHeading initial={items.length} />
          <WishlistActions cards={items} origin={siteUrl()} />
        </div>
        <WishlistGrid items={items} />
      </WishlistShown>
      <section aria-labelledby="alerts" className="mt-6 flex flex-col gap-3 border-t border-line pt-8">
        <h2 id="alerts" className="font-serif text-[23px] leading-tight font-[650] tracking-tight lg:text-[27px]">
          Alerts
        </h2>
        <p className="text-ink-3">
          We tell you by WhatsApp when your account has a mobile number, otherwise by email.{' '}
          <Link href={PROFILE_HREF} className="font-semibold underline underline-offset-2 hover:decoration-2">
            Add or change your number
          </Link>
        </p>
        <AlertList alerts={alerts} />
      </section>
    </>
  );
}
