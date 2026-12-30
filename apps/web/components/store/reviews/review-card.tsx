import type { PublicReview } from '@rp/shared/reviews';
import { CheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { LogoMark } from '@/components/store/logo';
import { editionLabel } from '@/lib/edition';
import { reviewDay, starWords } from '@/lib/reviews';
import { inArabicScript } from '@/lib/script';
import { cn } from '@/lib/utils';
import { ClampedText } from './clamped-text';
import styles from './reviews.module.css';
import { Stars } from './stars';

/** Urdu words are set right to left, in their own face. */
export const urdu = (text: string) =>
  inArabicScript(text) ? ({ lang: 'ur', dir: 'rtl', 'data-urdu': '' } as const) : {};

/** A card held to the shelf above it by a clip. `children`: what is written on it. */
export const HangingCard = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn(styles.card, className)}>
    <span aria-hidden className={styles.clip} />
    {children}
  </div>
);

/** That they bought the book from the shop, stamped on the card. */
export const VerifiedBuyer = () => (
  <span className="inline-flex -rotate-3 items-center gap-1 rounded-md border-2 border-current px-2 py-1 text-[13px] leading-none font-extrabold whitespace-nowrap text-ok-ink">
    <CheckIcon aria-hidden className="size-3.5" strokeWidth={3.6} />
    Verified buyer
  </span>
);

/**
 * One published review as a bookshop's shelf card: its stars, title and words, who wrote it (first name and city), that
 * they bought it, the edition and the day, and the shop's reply on a note of its own. `cut`: long words are cut short
 * with Read more (the book page).
 */
export function ReviewCard({ review: r, cut = false }: { review: PublicReview; cut?: boolean }) {
  return (
    <article className={styles.review}>
      <HangingCard>
        <Stars rating={r.rating} />
        <span className="sr-only">{starWords(r.rating)}</span>
        {r.title && (
          <h3 className={styles.title} {...urdu(r.title)}>
            {r.title}
          </h3>
        )}
        {r.body && (
          <div className={styles.words} {...urdu(r.body)}>
            {cut ? <ClampedText>{r.body}</ClampedText> : <p className="whitespace-pre-line">{r.body}</p>}
          </div>
        )}
        <div className={styles.by}>
          <p className="min-w-0">
            <strong className="font-serif text-lg leading-tight font-[650] [overflow-wrap:anywhere]">
              {r.name}, {r.city}
            </strong>
            <span className="mt-0.5 block text-[15px] text-ink-3">
              {editionLabel(r.edition.format, r.edition.languageCode)},{' '}
              <time dateTime={r.date} className="whitespace-nowrap">
                {reviewDay(r.date)}
              </time>
            </span>
          </p>
          <VerifiedBuyer />
        </div>
      </HangingCard>
      {r.reply && (
        <div className={styles.note}>
          <p className="flex items-center gap-2 font-bold">
            <LogoMark className="size-5" />
            Reply from Readers Planet
          </p>
          <p className="mt-1 break-words whitespace-pre-line" {...urdu(r.reply)}>
            {r.reply}
          </p>
        </div>
      )}
    </article>
  );
}
