import type { Metadata } from 'next';
import Image, { type StaticImageData } from 'next/image';
import { notFound } from 'next/navigation';
import files from '@/assets/art/print/step-files.webp';
import press from '@/assets/art/print/step-press.webp';
import priced from '@/assets/art/print/step-price.webp';
import proof from '@/assets/art/print/step-proof.webp';
import { BackBar } from '@/components/store/book/back-bar';
import { PrintCalculator } from '@/components/store/print/print-calculator';
import { PrintedBook } from '@/components/store/print/printed-book';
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
const STEPS: { art: StaticImageData; title: string; text: string }[] = [
  {
    art: priced,
    title: 'Get a price',
    text: 'Choose the size, binding, paper and copies. The price updates as you go.',
  },
  { art: files, title: 'Send your files', text: 'Your PDF and cover, here or on WhatsApp.' },
  {
    art: proof,
    title: 'Approve the proof',
    text: 'We check the files and message you a proof photo and the final price.',
  },
  {
    art: press,
    title: 'Pay, and we print',
    text: 'Pay by bank transfer, then we print and deliver anywhere in Pakistan.',
  },
];
const HEADING = 'font-serif text-[29px] leading-[1.1] font-[650] tracking-[-0.02em] lg:text-[40px]';

/**
 * Print on demand: the customer's book on a binder's bench, drawn as they choose it, with its price and the form; how
 * it works; and example prices from the current rates, as the books themselves on a shelf. Not found while closed.
 */
export default async function PrintPage() {
  const offer = await getPrintOffer();
  if (!offer.open || !offer.rates) notFound();
  const { whatsapp } = storeConfig();
  const examples = examplePrices(offer.rates);
  return (
    <>
      <BackBar title="Print on demand" backHref="/" backLabel="the shop" />
      <div className="mx-auto max-w-[1280px] px-4 pt-5 pb-28 lg:px-8 lg:pt-3 lg:pb-20">
        <PrintCalculator rates={offer.rates} whatsapp={whatsapp}>
          <h1 className="font-serif text-[35px] leading-[1.04] font-[650] tracking-[-0.022em] text-balance lg:text-[56px]">
            Print your book, from a single copy
          </h1>
          <p className="mt-3 max-w-[560px] text-[17px] text-ink-3 lg:mt-4 lg:text-lg">
            Theses, family histories, out-of-print books you own the rights to, notes. See the price as you choose.
          </p>
          {whatsapp && (
            <a
              href={whatsappHref(whatsapp, whatsappText('I have a question about printing a book'))}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: 'outline' }), 'mt-5 max-lg:hidden')}
            >
              Talk to us on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
            </a>
          )}
        </PrintCalculator>

        <section aria-labelledby="how" className="below-fold mt-16 lg:mt-24">
          <h2 id="how" className={HEADING}>
            How it works
          </h2>
          <ol className="mt-5 grid grid-cols-2 gap-x-[18px] gap-y-7 lg:mt-7 lg:grid-cols-4 lg:gap-x-[26px]">
            {STEPS.map((step) => (
              <li key={step.title}>
                <Image src={step.art} alt="" sizes="(min-width: 1024px) 290px, 50vw" className="h-auto w-full" />
                <h3 className="mt-3 font-serif text-lg leading-[1.2] font-[640] lg:text-xl">{step.title}</h3>
                <p className="mt-1 text-[15px] text-ink-3 lg:text-base">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {examples.length > 0 && (
          <section aria-labelledby="examples" className="below-fold mt-16 lg:mt-24">
            <h2 id="examples" className={HEADING}>
              Example prices
            </h2>
            <p className="mt-2 max-w-[620px] text-[17px] text-ink-3">
              On 80 gsm white paper with a matte cover, from our current rates. The calculator above prices any book.
            </p>
            <ul className="mt-6 grid grid-cols-2 gap-y-9 lg:grid-cols-4">
              {examples.map((r) => (
                <li key={r.label} className="flex min-w-0 flex-col">
                  <PrintedBook spec={r.spec} className="mx-auto w-[78%]" />
                  <div aria-hidden className="board mt-[-5px]" />
                  <div className="mt-4 flex flex-1 flex-col px-2 lg:px-4">
                    <h3 className="text-[16px] leading-snug font-semibold text-pretty">{r.label}</h3>
                    <dl className="mt-auto pt-2.5">
                      {[
                        ['1 copy', r.one],
                        [`${EXAMPLE_COPIES} copies, each`, r.each],
                      ].map(([copies, paisa]) => (
                        <div key={copies} className="flex flex-wrap justify-between gap-x-3">
                          <dt className="text-ink-3">{copies}</dt>
                          <dd className="font-bold whitespace-nowrap tabular-nums">{formatPKR(Number(paisa))}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
