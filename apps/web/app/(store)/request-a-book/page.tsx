import type { Metadata } from 'next';
import { RequestDesk } from '@/components/store/guide/request-desk';
import { WhatsAppGlyph } from '@/components/store/whatsapp-glyph';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';

export const metadata: Metadata = {
  title: 'Request a book',
  description:
    'Can’t find a book at Readers Planet? Tell us the title and we reply with a price and a delivery date. No obligation to buy.',
};

const NEXT = [
  'We check with our suppliers and importers.',
  'We message you the price and delivery date.',
  'Reply to confirm, and we order it for you.',
];

type Props = { searchParams: Promise<{ title?: string | string[] }> };

/**
 * A book the store doesn't stock: the form, and the shelf with the gap it would fill. Staff see requests in the admin and reply. `?title=`
 * fills in the title (a search that found nothing).
 */
export default async function RequestBookPage({ searchParams }: Props) {
  const { whatsapp } = storeConfig();
  const raw = (await searchParams).title;
  const title = typeof raw === 'string' ? raw.trim().slice(0, 300) || undefined : undefined;
  return (
    <RequestDesk
      title={title}
      heading={
        <>
          <h1 className="font-serif text-[36px] leading-[1.05] font-[650] tracking-[-0.022em] lg:text-[54px]">
            Request a book
          </h1>
          <p className="mt-3 max-w-[560px] text-[17px] text-ink-3 lg:mt-4 lg:text-lg">
            Can’t find it on our shelves? Tell us what you’re looking for. We reply with a price and delivery date. No
            obligation to buy.
          </p>
        </>
      }
    >
      <section className="lg:mt-9">
        <h2 className="font-serif text-[23px] leading-tight font-[650] tracking-[-0.018em] lg:text-[26px]">
          What happens next
        </h2>
        <ol className="mt-3.5 grid gap-3">
          {NEXT.map((step, i) => (
            <li key={step} className="flex items-center gap-3.5 text-[17px]">
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-full bg-rose font-serif text-[17px] font-[650] text-brand-strong"
              >
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </section>
      {whatsapp && (
        <section className="mt-9 rounded-3xl bg-soft px-6 py-6">
          <h2 className="font-serif text-[21px] leading-tight font-[650] tracking-[-0.015em]">School or bulk list?</h2>
          <p className="mt-1.5 text-ink-3">Send a photo of the list on WhatsApp and we quote the whole set.</p>
          <a
            href={whatsappHref(whatsapp, whatsappText('I have a book list to quote'))}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-whatsapp px-6 font-bold text-surface hover:brightness-110"
          >
            <WhatsAppGlyph className="size-5" />
            Send list on WhatsApp
          </a>
        </section>
      )}
    </RequestDesk>
  );
}
