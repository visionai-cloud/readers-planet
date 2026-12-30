'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { SaveStatus } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { sendPrintFile } from '@/lib/print-client';
import { useHydrated } from '@/lib/use-hydrated';
import { FileField } from './file-field';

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
  const [sent, setSent] = useState(0);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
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
    // Empty trays again.
    setSent((n) => n + 1);
    router.refresh();
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid items-start gap-5 md:grid-cols-2">
        <FileField
          key={`interior-${sent}`}
          id="interior"
          label={has.interior ? 'Replace the inside pages (PDF)' : 'Inside pages (PDF)'}
          hint="One PDF. Up to 50 MB."
          choose="Choose a PDF"
          accept="application/pdf,.pdf"
        />
        <FileField
          key={`cover-${sent}`}
          id="cover"
          label={has.cover ? 'Replace the cover' : 'Cover'}
          hint="A PDF or image. Up to 20 MB."
          choose="Choose a file"
          accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
        />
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
