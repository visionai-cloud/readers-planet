'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { authPost } from '@/lib/auth-client';
import { Field, FormError } from './auth-card';
import { useAuthForm } from './use-auth-form';
import { useHydrated } from '@/lib/use-hydrated';

type Step = 'password' | 'code' | 'backup';

/**
 * Staff sign-in: email and password, then the 6-digit code from the authenticator app (or a backup code). Without the
 * app set up yet, the password alone leads to setting it up.
 */
export function SignInForm({ next, again }: { next: string; again: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('password');
  const { error, setError, pending, submit } = useAuthForm();
  // A form handled only by script, sent before the script runs, would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step !== 'password') codeInput.current?.focus();
  }, [step]);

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
            // No authenticator app yet: setting it up comes first, then on to the page asked for.
            router.replace(`/admin/two-factor?${new URLSearchParams({ next })}`);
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
        <Button type="submit" disabled={pending || !hydrated}>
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
            code: String(form.get('code')).replace(/\s/g, ''),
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
          pattern="\s*([0-9]\s*){6}"
          required
        />
      )}
      <FormError message={error} />
      <Button type="submit" disabled={pending || !hydrated}>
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
