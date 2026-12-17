import type { PrintRates } from '@rp/shared/print';
import type { Metadata } from 'next';
import { RatesEditor } from '@/components/admin/print/rates-editor';
import { adminGet } from '@/lib/admin-session';

export const metadata: Metadata = { title: 'Print rates' };

export default async function PrintRatesPage() {
  const { isOpen, rates } = await adminGet<{ isOpen: boolean; rates: PrintRates | null }>('v1/admin/print/settings');
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="font-serif text-[28px] font-bold">Print rates</h1>
        <p className="text-ink-2">
          The store’s price calculator uses these, and every job is priced with them when it is sent. You confirm the
          final price after checking the files.
        </p>
      </div>
      <RatesEditor isOpen={isOpen} rates={rates} />
    </div>
  );
}
