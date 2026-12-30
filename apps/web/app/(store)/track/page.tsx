import type { Metadata } from 'next';
import { BackBar } from '@/components/store/book/back-bar';
import { TrackForm } from '@/components/store/checkout/track-form';
import { getStoreContent } from '@/lib/api';
import { publishedHelpHref } from '@/lib/site-links';
import { storeConfig } from '@/lib/store';

export const metadata: Metadata = {
  title: 'Track your order',
  description: 'See where your Readers Planet order is: confirmed, with the courier, or delivered.',
};

type Props = { searchParams: Promise<{ number?: string | string[] }> };

/** Tracking by order number and phone. `?number=` fills in the number (an order page's Track this order). */
export default async function TrackPage({ searchParams }: Props) {
  const [{ number: raw }, { pages }] = await Promise.all([searchParams, getStoreContent()]);
  const returnsHref = publishedHelpHref(pages, 'returns');
  const number =
    typeof raw === 'string' && /^(RP-?)?\d{1,10}$/i.test(raw.trim()) ? raw.trim().toUpperCase() : undefined;
  return (
    <>
      <BackBar title="Track your order" backHref="/" backLabel="the shop" />
      <div className="mx-auto max-w-[1280px] px-4 pt-4 pb-14 lg:px-8 lg:pt-6 lg:pb-[84px]">
        <TrackForm number={number} whatsapp={storeConfig().whatsapp} returnsHref={returnsHref} />
      </div>
    </>
  );
}
