import type { Metadata } from 'next';
import { BackBar } from '@/components/store/book/back-bar';
import { TrackForm } from '@/components/store/checkout/track-form';

export const metadata: Metadata = {
  title: 'Track your order',
  description: 'See where your Readers Planet order is: confirmed, with the courier, or delivered.',
};

export default function TrackPage() {
  return (
    <>
      <BackBar title="Track your order" backHref="/" backLabel="the shop" />
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 pt-3 pb-10 lg:gap-6 lg:px-8 lg:py-10">
        <div className="flex flex-col gap-2 max-lg:sr-only">
          <h1 className="font-serif text-3xl font-bold">Track your order</h1>
          <p className="text-ink-2">Enter your order number and the mobile number you ordered with.</p>
        </div>
        <TrackForm />
      </div>
    </>
  );
}
