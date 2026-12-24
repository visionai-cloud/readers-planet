'use client';

import { MAX_REVIEW_BODY, MAX_REVIEW_TITLE, reviewInputSchema, type MyReview } from '@rp/shared/reviews';
import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { accountSend } from '@/lib/account-client';
import { bookHref } from '@/lib/routes';
import { useHydrated } from '@/lib/use-hydrated';
import { cn } from '@/lib/utils';

/**
 * A customer's review of a book that reached them (design: Product.dc.html's Write a review): 1 to 5 stars, a title and
 * what they thought, both optional. Sent, it waits for staff to check it; a change sends it to be checked again.
 */
export function ReviewForm({ slug, title, review }: { slug: string; title: string; review: MyReview | null }) {
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [rating, setRating] = useState<number | null>(review?.rating ?? null);
  const [heading, setHeading] = useState(review?.title ?? '');
  const [body, setBody] = useState(review?.body ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    const parsed = reviewInputSchema.safeParse({ rating: rating ?? undefined, title: heading, body });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      setErrors(found);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setPending(true);
    const res = await accountSend<MyReview>('PUT', `reviews/${encodeURIComponent(slug)}`, parsed.data);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    setErrors({});
    setSent(true);
  };

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-5">
        <p className="font-semibold">Thanks. Your review shows on the book’s page once we’ve checked it.</p>
        <Link href={bookHref(slug)} className="font-semibold underline underline-offset-4 hover:decoration-2">
          Back to {title}
        </Link>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-5">
      <fieldset aria-describedby={errors.rating ? 'rating-error' : undefined}>
        <legend className="text-sm font-bold">Your rating</legend>
        <div className="mt-1 flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="inline-flex size-12 cursor-pointer items-center justify-center rounded-lg text-[32px] leading-none has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-[-3px] has-[:focus-visible]:outline-focus"
            >
              <input
                type="radio"
                name="rating"
                value={n}
                checked={rating === n}
                onChange={() => {
                  setRating(n);
                  setErrors(({ rating: _, ...rest }) => rest);
                }}
                aria-invalid={errors.rating ? true : undefined}
                className="sr-only"
              />
              <span aria-hidden className={cn(n <= (rating ?? 0) ? 'text-star' : 'text-line-strong')}>
                ★
              </span>
              <span className="sr-only">{n === 1 ? '1 star' : `${n} stars`}</span>
            </label>
          ))}
        </div>
        {errors.rating && (
          <p id="rating-error" className="text-sm font-semibold text-bad">
            {errors.rating}
          </p>
        )}
      </fieldset>
      <TextField
        id="review-title"
        label="Title (optional)"
        hint="A few words, like “Practical, not preachy”."
        value={heading}
        onChange={(e) => setHeading(e.target.value)}
        error={errors.title}
        maxLength={MAX_REVIEW_TITLE}
        autoComplete="off"
      />
      <TextArea
        id="review-body"
        label="Your review (optional)"
        hint="What did you think of the book? Please don’t give away the ending."
        value={body}
        onChange={(e) => setBody(e.target.value)}
        error={errors.body}
        maxLength={MAX_REVIEW_BODY}
        rows={6}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || !hydrated}>
          {pending ? 'Sending…' : review ? 'Send your changes' : 'Send review'}
        </Button>
        <SaveStatus error={error} saved={null} />
      </div>
    </form>
  );
}
