import type { PublicReview } from '@rp/shared/reviews';
import { editionLabel } from '@/lib/edition';
import { reviewDay, starText, starWords } from '@/lib/reviews';

/**
 * One published review (design: Product.dc.html): its stars, title and words, who wrote it (first name and city), that
 * they bought it, the edition, the day, and the shop's reply under it.
 */
export function ReviewCard({ review: r }: { review: PublicReview }) {
  return (
    <article className="flex flex-col gap-2 border-t border-line py-5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span aria-hidden className="text-lg tracking-[1px] text-star">
          {starText(r.rating)}
        </span>
        <span className="sr-only">{starWords(r.rating)}</span>
        {r.title && <h3 className="font-bold break-words">{r.title}</h3>}
      </div>
      {r.body && <p className="text-[15px] leading-relaxed break-words whitespace-pre-line text-ink-2">{r.body}</p>}
      <p className="text-[13px] text-ink-3">
        {r.name}, {r.city} · <span className="font-semibold whitespace-nowrap text-ok-ink">Verified buyer</span> ·{' '}
        {editionLabel(r.edition.format, r.edition.languageCode)} ·{' '}
        <time dateTime={r.date} className="whitespace-nowrap">
          {reviewDay(r.date)}
        </time>
      </p>
      {r.reply && (
        <div className="mt-1 rounded-xl bg-rose/50 px-4 py-3 text-[15px]">
          <p className="text-[13px] font-bold">Reply from Readers Planet</p>
          <p className="break-words whitespace-pre-line text-ink-2">{r.reply}</p>
        </div>
      )}
    </article>
  );
}
