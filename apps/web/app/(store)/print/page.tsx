import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BackBar } from '@/components/store/book/back-bar';
import { PrintCalculator } from '@/components/store/print/print-calculator';
import { getPrintOffer } from '@/lib/api';
import { formatPKR } from '@rp/shared';
import { buttonVariants } from '@/components/ui/button';
import { EXAMPLE_COPIES, examplePrices } from '@/lib/print-examples';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';
import { cn } from '@/lib/utils';

export const metadata: Metadata = {
  title: 'Print on demand',
  description:
    'Print your book from a PDF, from a single copy: choose the size, binding and paper and see the price. Delivered across Pakistan.',
};

// The way a print job goes, as the calculator's form and the job page carry it out.
const STEPS = [
  { title: 'Get a price', text: 'Choose the size, binding, paper and copies. The price updates as you go.' },
  { title: 'Send your files', text: 'Your PDF and cover, here or on WhatsApp.' },
  { title: 'Approve the proof', text: 'We check the files and message you a proof photo and the final price.' },
  { title: 'Pay, and we print', text: 'Pay by bank transfer, then we print and deliver anywhere in Pakistan.' },
];

/**
 * Print on demand (design: m-print.html, PrintService.dc.html): the calculator and the form, how it works, and example
 * prices from the current rates. Not found while closed.
 */
export default async function PrintPage() {
  const offer = await getPrintOffer();
  if (!offer.open || !offer.rates) notFound();
  const { whatsapp } = storeConfig();
  const examples = examplePrices(offer.rates);
  return (
    <>
      <BackBar title="Print on demand" backHref="/" backLabel="the shop" />
      <div className="mx-auto flex max-w-[1280px] flex-col gap-8 px-4 pt-[18px] pb-10 lg:gap-12 lg:px-8 lg:pt-8">
        {/* Desktop: the design's dark hero (PrintService.dc.html); phones: as m-print.html. */}
        <section className="flex flex-col gap-2 lg:gap-4 lg:rounded-2xl lg:bg-ink lg:px-12 lg:py-14 lg:text-paper">
          <span className="inline-flex h-6 items-center self-start rounded-md bg-marigold-soft px-2 text-xs font-bold text-marigold-ink">
            Print on demand
          </span>
          <h1 className="max-w-[680px] font-serif text-[26px] leading-[1.15] font-bold lg:text-[48px]">
            Print your book, from a single copy
          </h1>
          <p className="max-w-[680px] text-[15px] text-ink-3 lg:text-lg lg:text-on-dark-2">
            Theses, family histories, out-of-print books you own the rights to, notes. See the price as you choose.
          </p>
          <div className="hidden gap-3 pt-2 lg:flex">
            <a href="#price" className={buttonVariants()}>
              Get a price
            </a>
            {whatsapp && (
              <a
                href={whatsappHref(whatsapp, whatsappText('I have a question about printing a book'))}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  buttonVariants({ variant: 'outline' }),
                  'border-on-dark-border bg-transparent text-paper hover:bg-paper/10',
                )}
              >
                Talk to us on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
              </a>
            )}
          </div>
        </section>
        <div id="price" className="scroll-mt-4">
          <PrintCalculator rates={offer.rates} whatsapp={whatsapp} />
        </div>
        <section aria-labelledby="how" className="flex flex-col gap-4">
          <h2 id="how" className="font-serif text-xl font-semibold lg:text-[28px]">
            How it works
          </h2>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
                <span
                  aria-hidden
                  className="inline-flex size-7 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-paper"
                >
                  {i + 1}
                </span>
                <h3 className="font-sans text-base font-bold">{step.title}</h3>
                <p className="text-sm text-ink-2">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
        {examples.length > 0 && (
          <section aria-labelledby="examples" className="flex max-w-[680px] flex-col gap-3">
            <h2 id="examples" className="font-serif text-xl font-semibold lg:text-[28px]">
              Example prices
            </h2>
            <div className="overflow-x-auto rounded-xl border border-line bg-surface">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-soft/60 text-xs text-ink-2">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-bold">
                      Book
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-bold">
                      1 copy
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-bold">
                      {EXAMPLE_COPIES} copies, each
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {examples.map((r) => (
                    <tr key={r.label} className="border-b border-line last:border-b-0">
                      <th scope="row" className="px-4 py-3 font-normal">
                        {r.label}
                      </th>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatPKR(r.one)}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatPKR(r.each)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[13px] text-ink-3">
              On 80 gsm white paper with a matte cover, from our current rates. The calculator above prices any book.
            </p>
          </section>
        )}
      </div>
    </>
  );
}
