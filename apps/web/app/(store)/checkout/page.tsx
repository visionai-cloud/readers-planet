import { LockIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { BackBar } from '@/components/store/book/back-bar';
import { CheckoutView } from '@/components/store/checkout/checkout-view';
import { getStoreContent } from '@/lib/api';
import { policyLinks } from '@/lib/site-links';

export const metadata: Metadata = { title: 'Checkout', robots: { index: false, follow: false } };

export default async function CheckoutPage() {
  const { pages } = await getStoreContent();
  return (
    <>
      <BackBar
        title="Checkout"
        backHref="/cart"
        backLabel="your cart"
        tools={false}
        end={
          <span className="inline-flex items-center gap-1 px-3 text-[13px] text-ink-3">
            <LockIcon aria-hidden className="size-3.5" />
            Secure
          </span>
        }
      />
      <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-4 pt-3 pb-8 lg:gap-6 lg:px-8 lg:py-8">
        <h1 className="font-serif text-3xl font-bold max-lg:sr-only">Checkout</h1>
        <CheckoutView policies={policyLinks(pages)} />
      </div>
    </>
  );
}
