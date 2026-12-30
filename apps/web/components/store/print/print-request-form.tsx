'use client';

import type { PrintSpec } from '@rp/shared/print';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { Button } from '@/components/ui/button';
import { sendPrintFile, sendPrintJob } from '@/lib/print-client';
import { printJobHref } from '@/lib/routes';
import { whatsappHref, whatsappText } from '@/lib/store';
import { useHydrated } from '@/lib/use-hydrated';
import { FileField } from './file-field';

const MB = 1024 * 1024;
const HEADING = 'font-serif text-[27px] leading-tight font-[650] tracking-[-0.018em] lg:text-[32px]';

/**
 * Sends the job: the book's title, how to reach the customer, where to deliver, and the files (the inside pages as
 * one PDF; the cover, if ready). The job is made first, then each file goes up on its own; the job's page shows it
 * all after, and takes a file that didn't make it.
 */
export function PrintRequestForm({
  spec,
  priceOk,
  whatsapp,
  summary,
  onTitle,
}: {
  spec: PrintSpec;
  priceOk: boolean;
  whatsapp: string | null;
  summary: string;
  /** The book's title as it is typed. */
  onTitle?: (title: string) => void;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  // One per form: sending twice (a double tap, a retry) gives the same job.
  const [requestId] = useState(() => crypto.randomUUID());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (progress) return;
    const form = new FormData(e.currentTarget);
    const text = (k: string) => String(form.get(k) ?? '');
    const interior = form.get('interior') as File | null;
    const cover = form.get('cover') as File | null;
    const found: Record<string, string> = {};
    if (!interior || interior.size === 0) found.interior = 'Choose the PDF of your inside pages';
    else if (interior.size > 50 * MB) found.interior = 'This file is over 50 MB: send it on WhatsApp instead';
    if (cover && cover.size > 20 * MB) found.cover = 'This file is over 20 MB: send it on WhatsApp instead';
    if (Object.keys(found).length) {
      setErrors(found);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setError(null);
    setProgress('Sending your details…');
    const res = await sendPrintJob({
      ...spec,
      requestId,
      title: text('title'),
      customerName: text('customerName'),
      phone: text('phone'),
      email: text('email'),
      city: text('city'),
      area: text('area'),
      line1: text('line1'),
      note: text('note'),
    });
    if (!res.ok) {
      setProgress(null);
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    const to = printJobHref(res.number, res.token);
    setProgress('Uploading your inside pages…');
    const inside = await sendPrintFile(res.number, res.token, 'interior', interior!);
    let outside: { ok: boolean } = { ok: true };
    if (inside.ok && cover && cover.size > 0) {
      setProgress('Uploading your cover…');
      outside = await sendPrintFile(res.number, res.token, 'cover', cover);
    }
    // The job exists either way: its page says which file didn't arrive, and takes it again.
    const failed = !inside.ok ? 'interior' : !outside.ok ? 'cover' : null;
    router.push(failed ? `${to}&failed=${failed}` : to);
  };

  return (
    <form ref={formRef} id="send" onSubmit={submit} noValidate className="grid scroll-mt-6 gap-10">
      <section aria-labelledby="files" className="grid gap-5">
        <div>
          <h2 id="files" className={HEADING}>
            Send your files
          </h2>
          <p className="mt-2 text-[17px] text-ink-3">
            We check them and message you a proof photo and the final price. Nothing is printed until you’ve seen it and
            paid.
          </p>
        </div>
        <TextField
          id="title"
          label="Book title"
          hint="A working title is fine."
          error={errors.title}
          maxLength={200}
          onInput={(e) => onTitle?.(e.currentTarget.value)}
        />
        <div className="grid items-start gap-5 md:grid-cols-2">
          <FileField
            id="interior"
            label="Inside pages (PDF)"
            hint="One PDF, every page in order. Up to 50 MB."
            choose="Choose a PDF"
            accept="application/pdf,.pdf"
            error={errors.interior}
          />
          <FileField
            id="cover"
            label="Cover (optional)"
            hint="A PDF or image with back cover, spine and front. Up to 20 MB. Send it later if it isn’t ready."
            choose="Choose a file"
            accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
            error={errors.cover}
          />
        </div>
      </section>

      <section aria-labelledby="details" className="grid gap-5">
        <h2 id="details" className={HEADING}>
          Your details
        </h2>
        <div className="grid gap-5 md:grid-cols-2">
          <TextField
            id="customerName"
            label="Full name"
            autoComplete="name"
            error={errors.customerName}
            maxLength={100}
          />
          <TextField
            id="phone"
            label="Mobile number"
            hint="We send the proof and price here on WhatsApp."
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="0300 1234567"
            error={errors.phone}
            maxLength={20}
          />
          <TextField
            id="email"
            label="Email (optional)"
            type="email"
            autoComplete="email"
            error={errors.email}
            maxLength={200}
          />
          <TextField id="city" label="City" autoComplete="address-level2" error={errors.city} maxLength={60} />
          <TextField
            id="area"
            label="Area"
            hint="Like Gulberg III or DHA Phase 5."
            error={errors.area}
            maxLength={100}
          />
          <TextField
            id="line1"
            label="House, street and block"
            autoComplete="address-line1"
            error={errors.line1}
            maxLength={200}
          />
        </div>
        <TextArea id="note" label="Anything else? (optional)" rows={3} error={errors.note} maxLength={1000} />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!hydrated || !priceOk || !!progress} className="max-sm:w-full">
            {progress ?? 'Send for checking'}
          </Button>
          <SaveStatus error={error} saved={null} />
        </div>
        <p className="text-[15px] text-ink-3">
          Print jobs are paid in full before printing, by bank transfer; custom prints can’t be cash on delivery. We
          only print books you have the right to print.
          {whatsapp && (
            <>
              {' '}
              Files too big?{' '}
              <a
                href={whatsappHref(whatsapp, whatsappText(`I want to print a book: ${summary}`))}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ink underline underline-offset-4"
              >
                Send them on WhatsApp
              </a>
              .
            </>
          )}
        </p>
      </section>
    </form>
  );
}
