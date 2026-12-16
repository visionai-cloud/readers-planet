import type { Metadata } from 'next';
import { TrackForm } from '@/components/store/checkout/track-form';

export const metadata: Metadata = {
  title: 'Track your order',
  description: 'See where your Readers Planet order is: confirmed, with the courier, or delivered.',
};

export default function TrackPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10 lg:px-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-3xl font-bold">Track your order</h1>
        <p className="text-ink-2">Enter your order number and the mobile number you ordered with.</p>
      </div>
      <TrackForm />
    </div>
  );
}
