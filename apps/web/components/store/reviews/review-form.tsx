'use client';

import { MAX_REVIEW_BODY, MAX_REVIEW_TITLE, reviewInputSchema, type MyReview } from '@rp/shared/reviews';
import Link from 'next/link';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { Button, buttonVariants } from '@/components/ui/button';
import { accountSend } from '@/lib/account-client';
import { bookHref } from '@/lib/routes';
import { useHydrated } from '@/lib/use-hydrated';
import { cn } from '@/lib/utils';
import { HangingCard, urdu, VerifiedBuyer } from './review-card';
import styles from './reviews.module.css';
import { Stars } from './stars';

/**
 * A customer's review of a book that reached them (design: Product.dc.html's Write a review): 1 to 5 stars, a title and
 * what they thought, both optional. Beside it, the card it makes, hanging from the shelf the book stands on. Sent, it
 * waits for staff to check it; a change sends it to be checked again.
 */
export function ReviewForm({
  slug,
  title,
  review,
  name,
  children,
}: {
  slug: string;
  title: string;
  review: MyReview | null;
  /** The first name the review will show. */
  name: string;
  /** The book, standing on the shelf the card hangs from. */
  children: ReactNode;
}) {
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

  return (
    <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] xl:gap-x-24">
      {sent ? (
        <div role="status" className="self-start rounded-3xl bg-soft p-6 lg:p-8">
          <p className="font-serif text-[23px] leading-snug font-[650] tracking-[-0.015em]">
            Thanks. Your review shows on the book’s page once we’ve checked it.
          </p>
          <Link href={bookHref(slug)} className={cn(buttonVariants({ variant: 'outline' }), 'mt-5 bg-surface')}>
            Back to {title}
          </Link>
        </div>
      ) : (
        <form ref={formRef} onSubmit={submit} noValidate className="flex min-w-0 flex-col gap-6">
          <fieldset aria-describedby={errors.rating ? 'rating-error' : undefined}>
            <legend className="font-bold">Your rating</legend>
            <div className="mt-1.5 -ml-1.5 flex">
              {[1, 2, 3, 4, 5].map((n) => (
                <label
                  key={n}
                  className="inline-flex size-[58px] cursor-pointer items-center justify-center rounded-xl hover:bg-soft has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-[-3px] has-[:focus-visible]:outline-focus"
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
                  <span aria-hidden className={styles.star} data-on={n <= (rating ?? 0) || undefined} />
                  <span className="sr-only">{n === 1 ? '1 star' : `${n} stars`}</span>
                </label>
              ))}
            </div>
            {errors.rating && (
              <p id="rating-error" className="mt-1 text-sm font-semibold text-bad">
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
            <Button type="submit" disabled={pending || !hydrated} className="max-sm:w-full">
              {pending ? 'Sending…' : review ? 'Send your changes' : 'Send review'}
            </Button>
            <SaveStatus error={error} saved={null} />
          </div>
        </form>
      )}

      {/* The card as it will hang under the book. It repeats the form, so screen readers pass it by. */}
      <div aria-hidden className="min-w-0 self-start">
        {children}
        <HangingCard className="mx-3 mt-1">
          <Stars rating={rating ?? 0} />
          <p className={cn(styles.title, !heading.trim() && 'text-ink-3')} {...urdu(heading)}>
            {heading.trim() || 'Your title'}
          </p>
          <p
            className={cn(styles.words, 'line-clamp-[9] whitespace-pre-line', !body.trim() && 'text-ink-3')}
            {...urdu(body)}
          >
            {body.trim() || 'What you thought of the book.'}
          </p>
          <div className={styles.by}>
            <strong className="min-w-0 font-serif text-lg leading-tight font-[650] [overflow-wrap:anywhere]">
              {name}
            </strong>
            <VerifiedBuyer />
          </div>
        </HangingCard>
      </div>
    </div>
  );
}
