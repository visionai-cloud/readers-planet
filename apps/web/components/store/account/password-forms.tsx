'use client';

import { CUSTOMER_PASSWORD_MAX, CUSTOMER_PASSWORD_MIN } from '@rp/shared/account';
import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { Button } from '@/components/ui/button';
import { accountAuth } from '@/lib/account-client';
import { FORGOT_PASSWORD_HREF, SIGN_IN_HREF } from '@/lib/routes';
import { whatsappHref, whatsappText } from '@/lib/store';
import { useHydrated } from '@/lib/use-hydrated';

const CARD = 'flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:p-[26px]';
const ALERT = 'rounded-lg bg-bad-soft px-3.5 py-2.5 text-sm font-semibold text-bad empty:hidden';

/**
 * Asks for a reset link by email. The answer is the same whether or not the address has an account. When the store
 * can't send email yet, it says so and offers WhatsApp instead.
 */
export function ForgotPasswordForm({ whatsapp }: { whatsapp: string | null }) {
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [noEmail, setNoEmail] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // A form handled only by script, sent before the script runs, would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError('Enter the email address you signed up with');
      focusFirstError();
      return;
    }
    setFieldError(undefined);
    setPending(true);
    const res = await accountAuth('request-password-reset', {
      email,
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setPending(false);
    if (res.ok) return setSentTo(email);
    if (!res.ok && res.code === 'RESET_PASSWORD_DISABLED') setNoEmail(true);
    setError(res.message);
  };

  if (sentTo) {
    return (
      <section className={CARD} role="status">
        <h2 className="font-sans text-lg font-bold">Check your email</h2>
        <p className="text-[15px] text-ink-2">
          If an account uses <strong className="font-semibold text-ink">{sentTo}</strong>, we’ve sent it a link to
          choose a new password. The link works for an hour. Check your spam folder if it isn’t there in a few minutes.
        </p>
        <Link href={SIGN_IN_HREF} className="self-start text-sm font-semibold underline">
          Back to sign in
        </Link>
      </section>
    );
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate className={CARD} aria-label="Reset your password">
      <TextField
        id="email"
        label="Email address"
        type="email"
        autoComplete="email"
        spellCheck={false}
        autoCapitalize="none"
        maxLength={200}
        error={fieldError}
      />
      <p role="alert" className={ALERT}>
        {error}
      </p>
      {noEmail && whatsapp && (
        <a
          href={whatsappHref(whatsapp, whatsappText('I forgot my account password'))}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-12 items-center justify-center rounded-[10px] bg-whatsapp font-bold text-surface hover:brightness-110"
        >
          Message us on WhatsApp
        </a>
      )}
      <Button type="submit" disabled={pending || !hydrated}>
        {pending ? 'Sending…' : 'Send me a reset link'}
      </Button>
      <Link href={SIGN_IN_HREF} className="self-start text-sm font-semibold underline">
        Back to sign in
      </Link>
    </form>
  );
}

/** Chooses a new password, from the emailed link. Every browser is signed out; the customer signs in again. */
export function ResetPasswordForm({ token }: { token: string | null }) {
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  // A form handled only by script, sent before the script runs, would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();

  if (!token) {
    return (
      <section className={CARD}>
        <p role="alert" className={ALERT}>
          This reset link has expired or was already used. Ask for a new one.
        </p>
        <Link href={FORGOT_PASSWORD_HREF} className="self-start text-sm font-semibold underline">
          Ask for a new link
        </Link>
      </section>
    );
  }

  if (done) {
    return (
      <section className={CARD} role="status">
        <h2 className="font-sans text-lg font-bold">Password changed</h2>
        <p className="text-[15px] text-ink-2">
          Sign in with your new password. Anyone signed in with the old one has been signed out.
        </p>
        <Link
          href={SIGN_IN_HREF}
          className="inline-flex h-12 items-center justify-center rounded-[10px] border-[1.5px] border-primary bg-primary px-5 font-bold text-primary-foreground hover:brightness-95"
        >
          Sign in
        </Link>
      </section>
    );
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const newPassword = String(new FormData(e.currentTarget).get('password') ?? '');
    setError(null);
    if (newPassword.length < CUSTOMER_PASSWORD_MIN || newPassword.length > CUSTOMER_PASSWORD_MAX) {
      setFieldError(`Use ${CUSTOMER_PASSWORD_MIN} to ${CUSTOMER_PASSWORD_MAX} characters`);
      focusFirstError();
      return;
    }
    setFieldError(undefined);
    setPending(true);
    const res = await accountAuth('reset-password', { token, newPassword });
    setPending(false);
    if (res.ok) setDone(true);
    else setError(res.message);
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className={CARD} aria-label="Choose a new password">
      <TextField
        id="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        maxLength={CUSTOMER_PASSWORD_MAX}
        hint={`At least ${CUSTOMER_PASSWORD_MIN} characters.`}
        error={fieldError}
      />
      <p role="alert" className={ALERT}>
        {error}
      </p>
      <Button type="submit" disabled={pending || !hydrated}>
        {pending ? 'Saving…' : 'Save new password'}
      </Button>
    </form>
  );
}
