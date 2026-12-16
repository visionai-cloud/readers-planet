import type { Metadata } from 'next';
import { CartView } from '@/components/store/checkout/cart-view';

export const metadata: Metadata = { title: 'Your cart', robots: { index: false, follow: false } };

export default function CartPage() {
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 py-8 lg:px-8">
      <h1 className="font-serif text-3xl font-bold">Your cart</h1>
      <CartView />
    </div>
  );
}
