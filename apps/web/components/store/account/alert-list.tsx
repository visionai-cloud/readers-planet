'use client';

import type { AccountAlert, AlertKind } from '@rp/shared/alerts';
import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/admin/badge';
import { accountSend } from '@/lib/account-client';
import { alertKindLabel, alertNote, alertTitle, channelLabel } from '@/lib/alerts';
import { authorHref, bookHref } from '@/lib/routes';

const TONE: Record<AlertKind, 'ok' | 'bad' | 'info'> = { BACK_IN_STOCK: 'ok', PRICE_DROP: 'bad', NEW_BOOKS: 'info' };

/**
 * The customer's alerts (design: Wishlist.dc.html's Alerts): what kind, the book or author, what it waits for, how
 * they'll hear, and Stop (Remove, once a one-off alert has been sent).
 */
export function AlertList({ alerts: initial }: { alerts: AccountAlert[] }) {
  const [alerts, setAlerts] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stop = async (id: string) => {
    if (busy) return;
    setBusy(id);
    setError(null);
    const res = await accountSend('DELETE', `alerts/${id}`);
    setBusy(null);
    if (!res.ok) return setError(res.message);
    setAlerts((list) => list.filter((a) => a.id !== id));
  };

  if (alerts.length === 0) {
    return (
      <p className="text-ink-3">
        No alerts yet. Choose Notify me on a book that’s out of stock, or Follow an author, and we’ll tell you.
      </p>
    );
  }
  return (
    <>
      <ul className="flex flex-col divide-y divide-line border-y border-line">
        {alerts.map((a) => {
          const done = !!a.notifiedAt && a.kind !== 'NEW_BOOKS';
          const title = alertTitle(a);
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
              <span className="w-28 shrink-0">
                <Badge tone={TONE[a.kind]}>{alertKindLabel(a.kind)}</Badge>
              </span>
              <div className="flex min-w-0 flex-[1_1_220px] flex-col">
                <Link
                  href={a.book ? bookHref(a.book.slug) : authorHref(a.author?.slug ?? '')}
                  className="font-serif text-[17.5px] leading-snug font-[640] break-words underline-offset-4 hover:underline"
                >
                  {title}
                </Link>
                <span className="text-sm text-ink-3">{alertNote(a)}</span>
              </div>
              <span className="text-sm text-ink-2">{channelLabel(a.channel)}</span>
              <button
                type="button"
                onClick={() => void stop(a.id)}
                className="inline-flex min-h-11 items-center font-bold underline decoration-line-strong underline-offset-[5px] hover:decoration-2"
              >
                {busy === a.id ? (done ? 'Removing…' : 'Stopping…') : done ? 'Remove' : 'Stop'}
                <span className="sr-only">: {title}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p role="alert" className="text-sm font-semibold text-bad empty:hidden">
        {error}
      </p>
    </>
  );
}
