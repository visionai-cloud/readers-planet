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
      <div className="mx-auto max-w-[1280px] px-4 pb-8 lg:px-8 lg:pt-[30px]">
        <CheckoutView policies={policyLinks(pages)} />
      </div>
    </>
  );
}
