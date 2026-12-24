import type { AdminAlerts } from '@rp/shared/alerts';
import { formatPKR } from '@rp/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertRecipientRow } from '@/components/admin/alerts/alert-recipient';
import { alertContact, alertMessage } from '@/lib/admin-alerts';
import { alertKindLabel } from '@/lib/alerts';
import { adminGet } from '@/lib/admin-session';
import { editionLabel } from '@/lib/edition';
import { authorHref, bookHref } from '@/lib/routes';
import { siteUrl } from '@/lib/site';

export const metadata: Metadata = { title: 'Alerts to send' };

/**
 * Customers' alerts whose moment has come: a book back in stock, cheaper than when they asked, or a new book by an
 * author they follow. Each customer has the message ready to send on WhatsApp (or by email); Mark as told once sent.
 */
export default async function AlertsPage() {
  const alerts = await adminGet<AdminAlerts>('v1/admin/alerts');
  const origin = siteUrl();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-1">
        <h1 className="font-serif text-3xl font-bold text-balance">Alerts to send</h1>
        <p className="text-ink-2">
          Customers asked to hear when these things happened. Send each the prepared message, then mark them told:
          messages aren’t sent automatically yet. {alerts.waiting === 1 ? '1 alert is' : `${alerts.waiting} alerts are`}{' '}
          still waiting for their book or author.
        </p>
      </div>
      {alerts.groups.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-6 font-semibold">Nothing to send now.</p>
      ) : (
        <ul className="flex max-w-4xl flex-col gap-4">
          {alerts.groups.map((g) => {
            const key = `${g.kind}-${g.book?.edition.id ?? g.author?.slug}`;
            return (
              <li key={key}>
                <article aria-labelledby={key} className="rounded-xl border border-line bg-surface p-5">
                  <p className="text-[13px] font-bold text-ink-3">{alertKindLabel(g.kind)}</p>
                  <h2 id={key} className="font-serif text-xl font-bold break-words">
                    {g.book ? (
                      <Link href={bookHref(g.book.slug)} className="hover:underline">
                        {g.book.title}
                      </Link>
                    ) : (
                      <Link href={authorHref(g.author?.slug ?? '')} className="hover:underline">
                        {g.author?.name}
                      </Link>
                    )}
                  </h2>
                  {g.book && (
                    <p className="text-sm text-ink-2">
                      {editionLabel(g.book.edition.format, g.book.edition.languageCode)} · now{' '}
                      {formatPKR(g.book.pricePaisa)}
                    </p>
                  )}
                  <ul className="mt-2 divide-y divide-line">
                    {g.recipients.map((r) => (
                      <AlertRecipientRow
                        key={r.alertId}
                        recipient={r}
                        contact={alertContact(r, alertMessage(g, r, origin))}
                      />
                    ))}
                  </ul>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
