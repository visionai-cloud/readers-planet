import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackBar } from '@/components/store/book/back-bar';
import { PrintCalculator } from '@/components/store/print/print-calculator';
import { getPrintOffer } from '@/lib/api';
import { storeConfig } from '@/lib/store';

export const metadata: Metadata = {
  title: 'Print on demand',
  description:
    'Print your book from a PDF, from a single copy: choose the size, binding and paper and see the price. Delivered across Pakistan.',
};

/** Print on demand (design: m-print.html, PrintService.dc.html): the calculator and the form. Not found while closed. */
export default async function PrintPage() {
  const offer = await getPrintOffer();
  if (!offer.open || !offer.rates) notFound();
  const { whatsapp } = storeConfig();
  return (
    <>
      <BackBar title="Print on demand" backHref="/" backLabel="the shop" />
      <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 pt-[18px] pb-10 lg:px-8 lg:pt-8">
        <section className="flex max-w-[680px] flex-col gap-2">
          <span className="inline-flex h-6 items-center self-start rounded-md bg-[#fff1d6] px-2 text-xs font-bold text-marigold-ink">
            Print on demand
          </span>
          <h1 className="font-serif text-[26px] leading-[1.15] font-bold lg:text-[40px]">
            Print your book, from a single copy
          </h1>
          <p className="text-[15px] text-ink-3 lg:text-lg">
            Theses, family histories, out-of-print books you own the rights to, notes. See the price as you choose.
          </p>
        </section>
        <div id="price" className="scroll-mt-4">
          <PrintCalculator rates={offer.rates} whatsapp={whatsapp} />
        </div>
        <section aria-labelledby="how" className="flex max-w-[680px] flex-col gap-2">
          <h2 id="how" className="font-serif text-xl font-semibold">
            How it works
          </h2>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[15px]">
            <li>Send your PDF and cover, or send them on WhatsApp.</li>
            <li>We check the files and message you a proof photo and the final price.</li>
            <li>Pay by bank transfer, then we print.</li>
            <li>Delivered anywhere in Pakistan.</li>
          </ol>
        </section>
      </div>
    </>
  );
}
