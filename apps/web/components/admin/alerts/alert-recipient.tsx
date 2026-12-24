'use client';

import type { AlertRecipient } from '@rp/shared/alerts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { cn } from '@/lib/utils';

/**
 * One customer to tell (design: no screen yet; staff send by hand until messages are automatic): who, how to reach them,
 * the prepared WhatsApp message or email, and Mark as told once it's sent.
 */
export function AlertRecipientRow({
  recipient: r,
  contact,
}: {
  recipient: AlertRecipient;
  contact: { label: string; href: string } | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const told = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await adminApi('POST', 'alerts/notified', { ids: [r.alertId] });
    setBusy(false);
    if (!res.ok) return setError(res.message);
    router.refresh();
  };
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <div className="flex min-w-0 flex-[1_1_220px] flex-col">
        <span className="font-semibold break-words">{r.name}</span>
        <span className="text-sm text-ink-3">
          {r.channel === 'WHATSAPP' ? (r.phone ?? 'No number now') : (r.email ?? 'No email')} · waiting since {r.since}
        </span>
      </div>
      {contact ? (
        <a
          href={contact.href}
          target="_blank"
          rel="noreferrer"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
        >
          {contact.label}
          <span className="sr-only">
            {' '}
            to {r.name} (opens {contact.label.includes('WhatsApp') ? 'WhatsApp' : 'your email'})
          </span>
        </a>
      ) : (
        <span className="text-sm text-ink-3">No way to reach them</span>
      )}
      <Button type="button" size="sm" onClick={() => void told()}>
        {busy ? 'Saving…' : 'Mark as told'}
        <span className="sr-only">: {r.name}</span>
      </Button>
      <p role="alert" className="basis-full text-sm font-semibold text-bad empty:hidden">
        {error}
      </p>
    </li>
  );
}
