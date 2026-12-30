'use client';

import { CUSTOMER_PASSWORD_MIN, signUpSchema } from '@rp/shared/account';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { Button } from '@/components/ui/button';
import { accountAuth, afterSignIn } from '@/lib/account-client';
import { FORGOT_PASSWORD_HREF } from '@/lib/routes';
import { refreshAccount } from '@/lib/use-account';
import { cn } from '@/lib/utils';
import { useHydrated } from '@/lib/use-hydrated';

export type SignInMode = 'sign-in' | 'create';

/**
 * Sign in, or create an account, with an email address and password. Both lead back to `next` (the page the customer
 * came from), or to their account.
 */
export function SignInForm({ next, mode: initial }: { next: string | null; mode: SignInMode }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [mode, setMode] = useState<SignInMode>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // A form handled only by script, sent before the script runs, would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const creating = mode === 'create';

  const choose = (m: SignInMode) => {
    setMode(m);
    setErrors({});
    setError(null);
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const form = new FormData(e.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    setError(null);
    if (creating) {
      const parsed = signUpSchema.safeParse({ name: form.get('name') ?? '', email, password });
      if (!parsed.success) {
        const found: Record<string, string> = {};
        for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
        setErrors(found);
        focusFirstError();
        return;
      }
    } else if (!email || !password) {
      setErrors({
        ...(email ? {} : { email: 'Enter your email address' }),
        ...(password ? {} : { password: 'Enter your password' }),
      });
      focusFirstError();
      return;
    }
    setErrors({});
    setPending(true);
    const res = creating
      ? await accountAuth('sign-up/email', { name: String(form.get('name')).trim(), email, password })
      : await accountAuth('sign-in/email', { email, password });
    if (!res.ok) {
      setPending(false);
      setError(res.message);
      return;
    }
    await refreshAccount();
    router.replace(afterSignIn(next));
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6">
      <div role="group" aria-label="Sign in or create an account" className="grid grid-cols-2 rounded-full bg-soft p-1">
        {(
          [
            ['sign-in', 'Sign in'],
            ['create', 'Create account'],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => choose(m)}
            className={cn(
              'min-h-11 rounded-full font-semibold text-ink-3',
              mode === m && 'bg-surface font-bold text-ink shadow-[0_2px_8px_-3px_rgb(70_20_32/0.35)]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <form
        ref={formRef}
        aria-label={creating ? 'Create account' : 'Sign in'}
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-4"
      >
        {creating && <TextField id="name" label="Your name" autoComplete="name" maxLength={100} error={errors.name} />}
        <TextField
          id="email"
          label="Email address"
          type="email"
          autoComplete={creating ? 'email' : 'username'}
          spellCheck={false}
          autoCapitalize="none"
          maxLength={200}
          error={errors.email}
        />
        <TextField
          id="password"
          label="Password"
          type="password"
          autoComplete={creating ? 'new-password' : 'current-password'}
          maxLength={128}
          hint={creating ? `At least ${CUSTOMER_PASSWORD_MIN} characters.` : undefined}
          error={errors.password}
        />
        {!creating && (
          <Link
            href={FORGOT_PASSWORD_HREF}
            className="-mt-2 inline-flex min-h-11 items-center self-start font-bold underline underline-offset-4 hover:decoration-2"
          >
            Forgot your password?
          </Link>
        )}
        <p role="alert" className="rounded-2xl bg-bad-soft px-5 py-3 font-semibold text-bad empty:hidden">
          {error}
        </p>
        <Button type="submit" disabled={pending || !hydrated} className="h-[54px] text-[17px]">
          {pending ? (creating ? 'Creating your account…' : 'Signing in…') : creating ? 'Create account' : 'Sign in'}
        </Button>
      </form>
    </div>
  );
}
