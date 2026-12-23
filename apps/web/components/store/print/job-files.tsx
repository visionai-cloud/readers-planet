'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FieldShell, SaveStatus, inputClass } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { sendPrintFile } from '@/lib/print-client';
import { cn } from '@/lib/utils';
import { useHydrated } from '@/lib/use-hydrated';

/** Send or replace a job's file from its page (while staff haven't checked the files yet, or asked for a fix). */
export function JobFiles({
  number,
  token,
  has,
}: {
  number: number;
  token: string;
  has: { interior: boolean; cover: boolean };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Kept before any await: React clears `currentTarget` once the event has been handled.
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const files = (['interior', 'cover'] as const)
      .map((kind) => [kind, form.get(kind) as File | null] as const)
      .filter(([, f]) => f && f.size > 0);
    if (files.length === 0) return setError('Choose a file to send.');
    setPending(true);
    setError(null);
    for (const [kind, file] of files) {
      const res = await sendPrintFile(number, token, kind, file!);
      if (!res.ok) {
        setPending(false);
        return setError(res.message);
      }
    }
    setPending(false);
    setSaved('Sent. We’ll check it and message you.');
    formEl.reset();
    router.refresh();
  };
  const field = (kind: 'interior' | 'cover', label: string, accept: string, hint: string) => (
    <FieldShell id={kind} label={label} hint={hint}>
      <input
        id={kind}
        name={kind}
        type="file"
        accept={accept}
        className={cn(
          inputClass,
          'h-auto py-2.5 file:mr-3 file:rounded-md file:border-0 file:bg-soft file:px-3 file:py-1.5 file:font-semibold',
        )}
      />
    </FieldShell>
  );
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        {field(
          'interior',
          has.interior ? 'Replace the inside pages (PDF)' : 'Inside pages (PDF)',
          'application/pdf,.pdf',
          'One PDF. Up to 50 MB.',
        )}
        {field(
          'cover',
          has.cover ? 'Replace the cover' : 'Cover',
          'application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png',
          'A PDF or image. Up to 20 MB.',
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || !hydrated}>
          {pending ? 'Sending…' : 'Send files'}
        </Button>
        <SaveStatus error={error} saved={saved} />
      </div>
    </form>
  );
}
