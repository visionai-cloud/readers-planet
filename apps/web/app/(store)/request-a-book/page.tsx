import type { Metadata } from 'next';
import { RequestForm } from '@/components/store/request-form';
import { WhatsAppGlyph } from '@/components/store/whatsapp-glyph';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';

export const metadata: Metadata = {
  title: 'Request a book',
  description:
    'Can’t find a book at Readers Planet? Tell us the title and we reply with a price and a delivery date. No obligation to buy.',
};

type Props = { searchParams: Promise<{ title?: string | string[] }> };

/**
 * A book the store doesn't stock (design: RequestBook.dc.html). Staff see requests in the admin and reply. `?title=`
 * fills in the title (a search that found nothing).
 */
export default async function RequestBookPage({ searchParams }: Props) {
  const { whatsapp } = storeConfig();
  const raw = (await searchParams).title;
  const title = typeof raw === 'string' ? raw.trim().slice(0, 300) || undefined : undefined;
  return (
    <div className="mx-auto flex max-w-[1100px] flex-wrap items-start gap-9 px-4 pt-6 pb-12 lg:px-8 lg:pt-9 lg:pb-20">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-serif text-[30px] leading-[1.15] font-bold lg:text-[40px]">Request a book</h1>
          <p className="text-ink-3">
            Can’t find it on our shelves? Tell us what you’re looking for. We reply with a price and delivery date. No
            obligation to buy.
          </p>
        </div>
        <RequestForm title={title} />
      </div>
      <aside className="flex max-w-[360px] flex-[1_1_300px] flex-col gap-3.5">
        <section className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface p-[22px]">
          <h2 className="font-sans text-lg font-bold">What happens next</h2>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-[15px] text-ink-2">
            <li>We check with our suppliers and importers.</li>
            <li>We message you the price and delivery date.</li>
            <li>Reply to confirm, and we order it for you.</li>
          </ol>
        </section>
        {whatsapp && (
          <section className="flex flex-col gap-2.5 rounded-xl bg-ink p-[22px] text-paper">
            <h2 className="font-sans text-base font-bold">School or bulk list?</h2>
            <p className="text-[15px] text-on-dark-2">
              Send a photo of the list on WhatsApp and we quote the whole set.
            </p>
            <a
              href={whatsappHref(whatsapp, whatsappText('I have a book list to quote'))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-[46px] items-center justify-center gap-2 rounded-lg bg-whatsapp font-bold text-surface hover:brightness-110"
            >
              <WhatsAppGlyph className="size-5" />
              Send list on WhatsApp
            </a>
          </section>
        )}
      </aside>
    </div>
  );
}
