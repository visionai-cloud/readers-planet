import Image from 'next/image';
import Link from 'next/link';
import print from '@/assets/art/print.webp';
import { buttonVariants } from '@/components/ui/button';
import { PRINT_HREF } from '@/lib/routes';

/** Print on demand, between the shelves (only while the service is open). */
export function PrintBand() {
  return (
    <section aria-labelledby="print-band" className="below-fold mx-auto max-w-[1280px] px-4 pt-12 lg:px-8 lg:pt-20">
      <div className="grid items-center overflow-hidden rounded-3xl bg-brand-soft lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:rounded-[32px]">
        <div className="px-6 pt-8 lg:py-12 lg:pr-0 lg:pl-14">
          <h2
            id="print-band"
            className="font-serif text-[29px] leading-[1.08] font-[650] tracking-tight text-balance lg:text-[40px]"
          >
            Print your own book from a PDF
          </h2>
          <p className="mt-3.5 max-w-[440px] text-[17px] text-ink-3 lg:text-lg">
            One copy or a hundred. Choose the size, paper and cover, see the price straight away, and we check your file
            before printing.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`${PRINT_HREF}#price`} className={buttonVariants()}>
              Get a price
            </Link>
            <Link href={PRINT_HREF} className={buttonVariants({ variant: 'outline', className: 'bg-transparent' })}>
              How it works
            </Link>
          </div>
        </div>
        <Image src={print} alt="" sizes="(min-width: 1024px) 620px, 100vw" className="h-auto w-full" />
      </div>
    </section>
  );
}
