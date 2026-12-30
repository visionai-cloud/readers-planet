'use client';

import { BellIcon, CheckIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { findAlert, type AlertTarget } from '@/lib/alerts';
import { signInHref } from '@/lib/routes';
import { useAccount } from '@/lib/use-account';
import { useAlerts } from '@/lib/use-alerts';
import { cn } from '@/lib/utils';
import { CARD_BUTTON } from '../card-button';

/**
 * Sets an alert in one tap (design: Product.dc.html's Notify me, Author.dc.html's Follow): back in stock, a lower price,
 * or new books by an author. Set, it says so, with Stop. A guest is sent to sign in and back; alerts live in the
 * account (Wishlist and alerts), where every one can be stopped too.
 */
export function AlertButton({
  target,
  label,
  setLabel,
  look = 'button',
  big = false,
  detail,
  className,
}: {
  target: AlertTarget;
  /** What it offers: "Notify me when it’s back". */
  label: string;
  /** Once set: "We’ll tell you when it’s back". */
  setLabel: string;
  /**
   * A full button (`button`, `primary`), a text link beside other text (`link`), a line in the book page's list of
   * small things to do (`line`), or the button under a book's card (`card`).
   */
  look?: 'button' | 'primary' | 'link' | 'line' | 'card';
  /** Said after the label to screen readers, when the label alone doesn't say which edition. */
  detail?: string;
  /** The buy box's height (52 px). */
  big?: boolean;
  className?: string;
}) {
  const account = useAccount();
  const signedIn = account.status === 'signed-in';
  const { status, alerts, add, stop } = useAlerts(signedIn);
  const here = usePathname();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const alert = signedIn ? findAlert(alerts, target) : undefined;
  const style =
    look === 'link'
      ? 'inline-flex min-h-11 items-center gap-1.5 font-semibold underline underline-offset-4 hover:decoration-2 disabled:opacity-60'
      : look === 'line'
        ? 'inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold underline-offset-4 hover:underline disabled:opacity-60'
        : look === 'card'
          ? cn(CARD_BUTTON, 'border-line-strong hover:bg-soft disabled:opacity-60')
          : cn(buttonVariants({ variant: look === 'primary' ? 'default' : 'outline' }), big && 'h-[52px] lg:px-8');
  const icon =
    look === 'link' || look === 'card' ? null : (
      <BellIcon aria-hidden data-icon="inline-start" className={cn(look === 'line' && 'size-5 text-brand')} />
    );
  const more = detail ? <span className="sr-only">: {detail}</span> : null;

  if (account.status === 'signed-out') {
    return (
      <Link href={signInHref(here)} className={cn(style, className)}>
        {icon}
        {label}
        {more}
        <span className="sr-only"> (sign in first)</span>
      </Link>
    );
  }

  const run = async (act: () => Promise<{ ok: boolean; message?: string }>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const res = await act();
    setBusy(false);
    if (!res.ok) setProblem(res.message ?? 'That didn’t work. Try again in a moment.');
  };
  const input =
    target.kind === 'NEW_BOOKS'
      ? { kind: target.kind, authorSlug: target.authorSlug }
      : { kind: target.kind, editionId: target.editionId };

  return (
    <span
      aria-live="polite"
      className={cn('inline-flex flex-col items-start gap-1', look === 'card' && 'mt-1.5 flex w-full', className)}
    >
      {alert ? (
        <span className={cn('inline-flex flex-wrap items-center gap-x-3 gap-y-1', look === 'card' && 'text-sm')}>
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <CheckIcon aria-hidden className="size-4 text-ok" />
            {setLabel}
            {more}
          </span>
          <button
            type="button"
            onClick={() => void run(() => stop(alert.id))}
            className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 hover:decoration-2"
          >
            {busy ? 'Stopping…' : 'Stop'}
            {more}
          </button>
        </span>
      ) : (
        <button
          type="button"
          // Waiting for the account (or its alerts) to know whether this one is set; if the alerts didn't load, a press
          // still works (setting one twice is no change).
          disabled={!signedIn || status === 'idle' || status === 'loading'}
          onClick={() => void run(() => add(input))}
          className={cn(
            style,
            (look === 'button' || look === 'primary') && 'w-full sm:w-auto',
            // The wrapper has the card's top margin.
            look === 'card' && 'mt-0',
          )}
        >
          {icon}
          {busy ? 'Setting…' : label}
          {more}
        </button>
      )}
      {problem && <span className="text-sm font-semibold text-bad">{problem}</span>}
    </span>
  );
}
