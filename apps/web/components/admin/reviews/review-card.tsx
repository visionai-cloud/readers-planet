'use client';

import { MAX_REVIEW_REPLY, type AdminReview } from '@rp/shared/reviews';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/admin/badge';
import { SaveStatus, TextArea } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { editionLabel } from '@/lib/edition';
import { reviewDay, starText, starWords } from '@/lib/reviews';
import { bookHref } from '@/lib/routes';
import { useHydrated } from '@/lib/use-hydrated';

const STATE = {
  PENDING: { label: 'To check', tone: 'warn' },
  PUBLISHED: { label: 'Published', tone: 'ok' },
  REJECTED: { label: 'Not published', tone: 'neutral' },
} as const;

/**
 * A review for staff (design: admin reviews.html): stars and words, the book and edition, who wrote it (the name and
 * city on their order) and the order; publish it or keep it off the store, and reply under it.
 */
export function AdminReviewCard({ review: r }: { review: AdminReview }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [reply, setReply] = useState(r.reply ?? '');
  const [busy, setBusy] = useState<'publish' | 'reject' | 'reply' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const state = STATE[r.status];

  const act = async (kind: 'publish' | 'reject' | 'reply', send: () => ReturnType<typeof adminApi<AdminReview>>) => {
    if (busy) return;
    setBusy(kind);
    setError(null);
    setSaved(null);
    const res = await send();
    setBusy(null);
    if (!res.ok) return setError(res.errors.reply ?? res.message);
    setSaved(
      kind === 'publish'
        ? 'Published.'
        : kind === 'reject'
          ? 'Kept off the store.'
          : res.data.reply
            ? 'Reply saved.'
            : 'Reply removed.',
    );
    router.refresh();
  };
  const sendReply = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void act('reply', () => adminApi<AdminReview>('PUT', `reviews/${r.id}/reply`, { reply }));
  };

  return (
    <article
      aria-labelledby={`review-${r.id}`}
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span aria-hidden className="text-lg tracking-[1px] text-star">
          {starText(r.rating)}
        </span>
        <h2 id={`review-${r.id}`} className="font-bold break-words">
          <span className="sr-only">{starWords(r.rating)}: </span>
          {r.title ?? 'No title'}
        </h2>
        <span className="ml-auto">
          <Badge tone={state.tone}>{state.label}</Badge>
        </span>
      </div>
      {r.body ? (
        <p className="text-[15px] leading-relaxed break-words whitespace-pre-line">{r.body}</p>
      ) : (
        <p className="text-[15px] text-ink-3">Stars only, no words.</p>
      )}
      <p className="text-[13px] text-ink-3">
        <Link
          href={bookHref(r.work.slug)}
          className="font-semibold text-ink underline underline-offset-2 hover:decoration-2"
        >
          {r.work.title}
        </Link>{' '}
        · {editionLabel(r.edition.format, r.edition.languageCode)} · {r.customer.name}, {r.customer.city} ·{' '}
        <Link
          href={`/admin/orders/${r.order.id}`}
          className="font-semibold text-ink underline underline-offset-2 hover:decoration-2"
        >
          RP-{r.order.number}
        </Link>{' '}
        · <time dateTime={r.date}>{reviewDay(r.date)}</time>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {r.status !== 'PUBLISHED' && (
          <Button
            type="button"
            size="sm"
            disabled={!hydrated}
            onClick={() => void act('publish', () => adminApi<AdminReview>('POST', `reviews/${r.id}/publish`))}
          >
            {busy === 'publish' ? 'Publishing…' : 'Publish'}
          </Button>
        )}
        {r.status !== 'REJECTED' && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!hydrated}
            onClick={() => void act('reject', () => adminApi<AdminReview>('POST', `reviews/${r.id}/reject`))}
          >
            {busy === 'reject' ? 'Saving…' : r.status === 'PUBLISHED' ? 'Take off the store' : 'Don’t publish'}
          </Button>
        )}
      </div>
      <form onSubmit={sendReply} noValidate className="flex flex-col gap-2 border-t border-line pt-3">
        <TextArea
          id={`reply-${r.id}`}
          label={r.reply ? 'Your reply (shown under the review)' : 'Reply (optional, shown under the review)'}
          hint="Thank them, or say how you put things right. Leave it blank to remove the reply."
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          maxLength={MAX_REVIEW_REPLY}
          rows={3}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" variant="outline" disabled={!hydrated}>
            {busy === 'reply' ? 'Saving…' : 'Save reply'}
          </Button>
          <SaveStatus error={error} saved={saved} />
        </div>
      </form>
    </article>
  );
}
