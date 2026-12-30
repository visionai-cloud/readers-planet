'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { TextField } from '@/components/forms/fields';
import { Button, buttonVariants } from '@/components/ui/button';
import { accountSend } from '@/lib/account-client';
import { signInHref } from '@/lib/routes';
import { refreshAccount, useAccount } from '@/lib/use-account';
import { cn } from '@/lib/utils';
import { showToast } from '../toast';
import { useHydrated } from '@/lib/use-hydrated';

const CLAIM = 'claim';

/**
 * On a guest's order page (design: m-confirmation.html): an account keeps this order and fills in checkout next time.
 * Creating one (or signing in) comes back here and takes the order in (OrderClaim). Shown only to someone signed out,
 * for an order in no account yet.
 */
export function SaveForNextTime({ number, token, inAccount }: { number: number; token: string; inAccount: boolean }) {
  const account = useAccount();
  if (inAccount || account.status !== 'signed-out') return null;
  const back = signInHref(`/orders/${number}?${new URLSearchParams({ t: token, [CLAIM]: '1' })}`);
  return (
    <section
      aria-labelledby="save-details"
      className="mt-8 flex flex-col items-start gap-3 rounded-[22px] bg-soft p-5 lg:px-7 lg:py-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="save-details" className="font-sans text-lg font-bold">
          Save your details for next time?
        </h2>
        <p className="text-ink-3">
          Create an account and this order goes into it, with the ones after it. Next time, checkout fills in your
          details.
        </p>
      </div>
      <Link href={`${back}&mode=create`} className={buttonVariants({ variant: 'outline' })}>
        Create my account
      </Link>
      <p className="text-ink-3">
        Have one?{' '}
        <Link href={back} className="font-semibold text-ink underline">
          Sign in
        </Link>{' '}
        to keep this order in it.
      </p>
    </section>
  );
}

/**
 * Back from creating an account or signing in (`?claim=1`): this order goes into the account, once. Unless the
 * account's email is the one given at checkout, the API asks for the order's mobile number first (links get passed
 * on), so this asks for it here.
 */
export function OrderClaim({ number, token, phone }: { number: number; token: string; phone: string }) {
  const account = useAccount();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const done = useRef(false);
  const asked = params.get(CLAIM) === '1';
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();

  const finish = async () => {
    await refreshAccount();
    router.replace(`${pathname}?${new URLSearchParams({ t: token })}`, { scroll: false });
  };
  const send = async (extra: { phone?: string } = {}) => {
    const res = await accountSend('POST', 'orders/claim', { number, token, ...extra });
    if (res.ok) {
      setConfirming(false);
      showToast({
        text: `Order RP-${number} is in your account`,
        done: true,
        action: { label: 'Your orders', href: '/account' },
      });
      await finish();
    } else if (res.code === 'CONFIRM_PHONE') {
      setConfirming(true);
    } else if (confirming && (res.errors.phone || res.code === 'TOO_MANY_ATTEMPTS')) {
      setError(res.errors.phone ?? res.message);
    } else {
      setConfirming(false);
      showToast({ text: res.message, done: false });
      await finish();
    }
  };

  useEffect(() => {
    if (!asked || done.current || account.status !== 'signed-in') return;
    done.current = true;
    void send();
    // `send` reads only props and setters; the claim is asked once.
  }, [asked, account.status]);

  if (!confirming) return null;
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    await send({ phone: String(new FormData(e.currentTarget).get('claim-phone')) });
    setPending(false);
  };
  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="claim-title"
      className="mb-8 flex max-w-xl flex-col gap-3 rounded-[22px] border-[1.5px] border-brand bg-surface p-5 lg:p-7"
    >
      <h2 id="claim-title" className="font-sans text-lg font-bold">
        Add this order to your account
      </h2>
      <TextField
        id="claim-phone"
        label="Mobile number on this order"
        hint={`The one you gave at checkout: ${phone}`}
        error={error ?? undefined}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        maxLength={20}
        autoFocus
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || !hydrated}>
          {pending ? 'Adding…' : 'Add to my account'}
        </Button>
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            void finish();
          }}
          className={cn(buttonVariants({ variant: 'link' }), 'px-0')}
        >
          Not now
        </button>
      </div>
    </form>
  );
}
