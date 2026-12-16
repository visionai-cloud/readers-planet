'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { authPost } from '@/lib/auth-client';
import { Field, FormError } from './auth-card';

type Step = 'password' | 'code' | 'backup';

/**
 * Staff sign-in: email and password, then the 6-digit code from the authenticator app (or a backup code). Without the
 * app set up yet, the password alone leads to setting it up.
 */
export function SignInForm({ next, again }: { next: string; again: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('password');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step !== 'password') codeInput.current?.focus();
  }, [step]);

  const submit = async (e: FormEvent<HTMLFormElement>, run: (form: FormData) => Promise<void>) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    await run(new FormData(e.currentTarget));
    setPending(false);
  };

  const signedIn = () => {
    router.replace(next);
    router.refresh();
  };

  if (step === 'password') {
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) =>
          submit(e, async (form) => {
            const res = await authPost<{ twoFactorRedirect?: boolean }>('sign-in/email', {
              email: form.get('email'),
              password: form.get('password'),
            });
            if (!res.ok) return setError(res.message);
            if (res.data?.twoFactorRedirect) return setStep('code');
            // No authenticator app yet: setting it up comes first.
            router.replace('/admin/two-factor');
          })
        }
      >
        {again && (
          <p className="rounded-[10px] bg-soft px-3.5 py-3 text-sm">
            For your security, sign in again with your authenticator app code.
          </p>
        )}
        <Field id="email" name="email" label="Email" type="email" autoComplete="username" required />
        <Field
          id="password"
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
        />
        <FormError message={error} />
        <Button type="submit" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    );
  }

  const backup = step === 'backup';
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) =>
        submit(e, async (form) => {
          const res = await authPost(backup ? 'two-factor/verify-backup-code' : 'two-factor/verify-totp', {
            code: String(form.get('code')).trim(),
          });
          if (!res.ok) return setError(res.message);
          signedIn();
        })
      }
    >
      {backup ? (
        <Field
          ref={codeInput}
          key="backup"
          id="code"
          name="code"
          label="Backup code"
          hint="One of the codes you saved when you set up the app. Each works once."
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      ) : (
        <Field
          ref={codeInput}
          key="totp"
          id="code"
          name="code"
          label="Code from your authenticator app"
          hint="The 6-digit code for Readers Planet."
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
        />
      )}
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending ? 'Checking…' : 'Continue'}
      </Button>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="link" onClick={() => (setError(null), setStep(backup ? 'code' : 'backup'))}>
          {backup ? 'Use the app code instead' : 'Use a backup code'}
        </Button>
        <Button type="button" variant="link" onClick={() => (setError(null), setStep('password'))}>
          Start again
        </Button>
      </div>
    </form>
  );
}
