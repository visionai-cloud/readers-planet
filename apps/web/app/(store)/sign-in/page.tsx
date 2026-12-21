import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInForm } from '@/components/store/account/sign-in-form';
import { afterSignIn } from '@/lib/account-client';
import { currentCustomer } from '@/lib/account-server';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ next?: string | string[]; mode?: string | string[] }> };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

/**
 * Sign in or create an account (design: SignIn.dc.html, its email and password way). Someone already signed in goes
 * straight on.
 */
export default async function SignInPage({ searchParams }: Props) {
  const params = await searchParams;
  const next = one(params.next);
  if (await currentCustomer()) redirect(afterSignIn(next));
  return (
    <div className="mx-auto flex max-w-[1116px] flex-col gap-7 px-4 pt-6 pb-12 lg:px-8 lg:pt-12 lg:pb-20">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-serif text-[30px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[40px]">
          Sign in or create an account
        </h1>
        <p className="text-ink-2 lg:text-[17px]">Checking out? You don’t need an account.</p>
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className="min-w-0 flex-[1_1_380px] lg:max-w-[460px]">
          <SignInForm next={next} mode={one(params.mode) === 'create' ? 'create' : 'sign-in'} />
        </div>
        <aside className="flex flex-[1_1_300px] flex-col gap-3 rounded-2xl bg-soft p-[26px] lg:max-w-[356px]">
          <h2 className="font-sans text-lg font-bold">With an account you can</h2>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-[15px] text-ink-2">
            <li>See every order you’ve placed, and its progress</li>
            <li>Save addresses for faster checkout</li>
            <li>Keep a wishlist of books for later</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
