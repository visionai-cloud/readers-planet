'use client';

import { formatPakistaniMobile } from '@rp/shared';
import { REPLY_BY, REQUEST_FORMATS, REQUEST_LANGUAGES } from '@rp/shared/content';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { SaveStatus, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { whatsappHref } from '@/lib/store';

export interface StaffBookRequest {
  id: string;
  title: string;
  author: string | null;
  isbn: string | null;
  language: string;
  format: string;
  copies: number;
  phone: string;
  replyBy: string;
  email: string | null;
  note: string | null;
  status: 'NEW' | 'FOUND' | 'UNAVAILABLE';
  staffNote: string | null;
  createdAt: string;
}

const labelOf = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((o) => o.value === value)?.label ?? value;
const when = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Karachi',
});

/** One request: what the customer wants, how to reply to them, and what staff found. */
export function RequestRow({ request: r }: { request: StaffBookRequest }) {
  const router = useRouter();
  const [note, setNote] = useState(r.staffNote ?? '');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const mark = async (status: StaffBookRequest['status']) => {
    setPending(true);
    setError(null);
    const res = await adminApi('PATCH', `book-requests/${r.id}`, { status, staffNote: note });
    setPending(false);
    if (!res.ok) return setError(res.message);
    router.refresh();
  };
  const details = [
    r.author && `by ${r.author}`,
    r.isbn && `ISBN ${r.isbn}`,
    r.language !== 'any' && labelOf(REQUEST_LANGUAGES, r.language),
    r.format !== 'any' && labelOf(REQUEST_FORMATS, r.format),
    r.copies > 1 && `${r.copies} copies`,
  ].filter(Boolean);
  const reply =
    r.replyBy === 'email' && r.email
      ? {
          href: `mailto:${r.email}?subject=${encodeURIComponent(`Your request: ${r.title}`)}`,
          label: `Email ${r.email}`,
        }
      : r.replyBy === 'sms'
        ? { href: `sms:${r.phone}`, label: `SMS ${formatPakistaniMobile(r.phone)}` }
        : {
            href: whatsappHref(r.phone, `Hi, this is Readers Planet about your request for ${r.title}: `),
            label: `WhatsApp ${formatPakistaniMobile(r.phone)}`,
          };

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-serif text-lg font-bold">{r.title}</h2>
        <span className="text-[13px] text-ink-3">{when.format(new Date(r.createdAt))}</span>
      </div>
      {details.length > 0 && <p className="text-sm text-ink-2">{details.join(' · ')}</p>}
      {r.note && <p className="rounded-lg bg-soft px-3 py-2 text-sm break-words whitespace-pre-line">{r.note}</p>}
      <p className="text-sm">
        Wants a reply by {labelOf(REPLY_BY, r.replyBy)}:{' '}
        <a href={reply.href} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
          {reply.label}
        </a>
      </p>
      <TextField
        id={`note-${r.id}`}
        label="Note for staff"
        hint="What you found: supplier, price, date."
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={1000}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" disabled={pending} onClick={() => mark('FOUND')}>
          Mark found<span className="sr-only">: {r.title}</span>
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => mark('UNAVAILABLE')}>
          Can’t get it<span className="sr-only">: {r.title}</span>
        </Button>
        {r.status !== 'NEW' && (
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => mark('NEW')}>
            Move back to new
          </Button>
        )}
        <SaveStatus error={error} saved={null} />
      </div>
    </li>
  );
}
