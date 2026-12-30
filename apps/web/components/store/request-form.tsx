'use client';

import { REPLY_BY, REQUEST_FORMATS, REQUEST_LANGUAGES, type BookRequestInput } from '@rp/shared/content';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { SaveStatus, SelectField, TextArea, TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { Button } from '@/components/ui/button';
import { submitBookRequest } from '@/lib/request-client';
import { useHydrated } from '@/lib/use-hydrated';

const OPTIONAL = <span className="font-normal text-ink-3">(optional)</span>;
const REQUIRED = <span className="font-normal text-ink-3">(required)</span>;

/** The request-a-book form (design: RequestBook.dc.html). Sent, it says what happens next and offers another. */
export function RequestForm({
  title,
  onSent,
  onAnother,
}: {
  /** Filled in already (from a search that found nothing). */
  title?: string;
  /** For the shelf beside it: the request went, and the next one starts. */
  onSent?: (sent: true) => void;
  onAnother?: () => void;
}) {
  const [sent, setSent] = useState<{ title: string; replyBy: string } | null>(null);
  // The title from the search fills in the first request only: Request another book starts blank.
  const [prefill, setPrefill] = useState(title);
  const [replyBy, setReplyBy] = useState<string>('whatsapp');
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const done = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  useEffect(() => {
    if (sent) done.current?.focus();
  }, [sent]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '');
    const copies = Number(text('copies').trim() || '1');
    setPending(true);
    setError(null);
    const res = await submitBookRequest({
      title: text('title'),
      author: text('author'),
      isbn: text('isbn'),
      language: text('language') as BookRequestInput['language'],
      format: text('format') as BookRequestInput['format'],
      copies: Number.isInteger(copies) ? copies : 0,
      phone: text('phone'),
      replyBy: replyBy as BookRequestInput['replyBy'],
      email: text('email'),
      note: text('note'),
    });
    setPending(false);
    if (!res.ok) {
      setError(res.message);
      setErrors(res.errors);
      focusFirstError();
      return;
    }
    setErrors({});
    setSent({ title: text('title').trim(), replyBy });
    onSent?.(true);
  };

  if (sent) {
    const via = REPLY_BY.find((r) => r.value === sent.replyBy)?.label ?? 'WhatsApp';
    return (
      <section className="flex flex-col gap-3 rounded-3xl bg-soft p-6 lg:p-8">
        <h2 ref={done} tabIndex={-1} className="font-serif text-[27px] leading-tight font-[650] tracking-[-0.018em]">
          Request sent
        </h2>
        <p>
          We’ll look for <strong>{sent.title}</strong> and reply by {via} with a price and a delivery date.
        </p>
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => {
            setPrefill(undefined);
            setSent(null);
            onAnother?.();
          }}
        >
          Request another book
        </Button>
      </section>
    );
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-5">
      <TextField
        id="title"
        label={<>Book title {REQUIRED}</>}
        error={errors.title}
        defaultValue={prefill}
        maxLength={300}
        required
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField id="author" label={<>Author {OPTIONAL}</>} error={errors.author} maxLength={200} />
        <TextField
          id="isbn"
          label={<>ISBN {OPTIONAL}</>}
          error={errors.isbn}
          inputMode="numeric"
          placeholder="978…"
          maxLength={20}
        />
        <SelectField
          id="language"
          label="Language"
          options={[...REQUEST_LANGUAGES]}
          defaultValue="any"
          error={errors.language}
        />
        <SelectField
          id="format"
          label="Format"
          options={[...REQUEST_FORMATS]}
          defaultValue="any"
          error={errors.format}
        />
        <TextField
          id="copies"
          label="How many copies?"
          error={errors.copies}
          inputMode="numeric"
          defaultValue="1"
          maxLength={3}
        />
        <TextField
          id="phone"
          label={<>Mobile number {REQUIRED}</>}
          error={errors.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="0300 1234567"
          maxLength={20}
          required
        />
      </div>
      <fieldset className="flex flex-wrap items-center gap-2.5">
        <legend className="float-left mr-1.5 font-bold">Reply to me on</legend>
        {REPLY_BY.map((r) => (
          <label
            key={r.value}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-input px-4 font-semibold has-checked:border-brand has-checked:bg-brand-soft"
          >
            <input
              type="radio"
              name="replyBy"
              value={r.value}
              checked={replyBy === r.value}
              onChange={() => setReplyBy(r.value)}
              className="size-4 accent-brand"
            />
            {r.label}
          </label>
        ))}
      </fieldset>
      {replyBy === 'email' && (
        <TextField
          id="email"
          label="Email address"
          error={errors.email}
          type="email"
          spellCheck={false}
          autoComplete="email"
          maxLength={200}
        />
      )}
      <TextArea
        id="note"
        label={<>Anything else? {OPTIONAL}</>}
        error={errors.note}
        rows={3}
        placeholder="Edition, publisher, a school book list…"
        maxLength={1000}
        className="[&_textarea]:min-h-24"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || !hydrated} className="h-[52px] px-[26px]">
          {pending ? 'Sending…' : 'Send request'}
        </Button>
        <SaveStatus error={error} saved={null} />
      </div>
    </form>
  );
}
