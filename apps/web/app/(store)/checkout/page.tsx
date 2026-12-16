import type { Metadata } from 'next';
import { CheckoutView } from '@/components/store/checkout/checkout-view';

export const metadata: Metadata = { title: 'Checkout', robots: { index: false, follow: false } };

export default function CheckoutPage() {
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 py-8 lg:px-8">
      <h1 className="font-serif text-3xl font-bold">Checkout</h1>
      <CheckoutView />
    </div>
  );
}
