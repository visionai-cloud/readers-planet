'use client';

import { useState, type FormEvent } from 'react';

/**
 * The shared steps of the sign-in and set-up forms: one request at a time, the last error shown, and the form usable
 * again afterwards, even if the step throws.
 */
export function useAuthForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>, run: (form: FormData) => Promise<void>) => {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await run(new FormData(e.currentTarget));
    } finally {
      setPending(false);
    }
  };
  return { error, setError, pending, submit };
}
