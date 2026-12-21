'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { accountSend } from '@/lib/account-client';
import { signInHref } from '@/lib/routes';
import { refreshAccount, useAccount } from '@/lib/use-account';
import { showToast } from '../toast';

const CLAIM = 'claim';

/**
 * On a guest's order page (design: m-confirmation.html): an account keeps this order and fills in checkout next time.
 * Creating one (or signing in) comes back here and takes the order in (OrderClaim). Shown only to someone signed out.
 */
export function SaveForNextTime({ number, token }: { number: number; token: string }) {
  const account = useAccount();
  if (account.status !== 'signed-out') return null;
  const back = signInHref(`/orders/${number}?${new URLSearchParams({ t: token, [CLAIM]: '1' })}`);
  return (
    <section
      aria-labelledby="save-details"
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id="save-details" className="font-sans text-base font-bold">
          Save your details for next time?
        </h2>
        <p className="text-sm text-ink-2">
          Create an account and this order goes into it, with the ones after it. Next time, checkout fills in your
          details.
        </p>
      </div>
      <Link href={`${back}&mode=create`} className={buttonVariants({ variant: 'outline' })}>
        Create my account
      </Link>
      <p className="text-sm text-ink-2">
        Have one?{' '}
        <Link href={back} className="font-semibold text-ink underline">
          Sign in
        </Link>{' '}
        to keep this order in it.
      </p>
    </section>
  );
}

/** Back from creating an account or signing in (`?claim=1`): this order goes into the account, once. */
export function OrderClaim({ number, token }: { number: number; token: string }) {
  const account = useAccount();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const done = useRef(false);
  const asked = params.get(CLAIM) === '1';

  useEffect(() => {
    if (!asked || done.current || account.status !== 'signed-in') return;
    done.current = true;
    void accountSend('POST', 'orders/claim', { number, token }).then(async (res) => {
      showToast(
        res.ok
          ? {
              text: `Order RP-${number} is in your account`,
              done: true,
              action: { label: 'Your orders', href: '/account' },
            }
          : { text: res.message, done: false },
      );
      await refreshAccount();
      router.replace(`${pathname}?${new URLSearchParams({ t: token })}`, { scroll: false });
    });
  }, [asked, account.status, number, token, pathname, router]);
  return null;
}
