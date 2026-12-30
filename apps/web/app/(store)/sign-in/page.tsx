import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInDesk } from '@/components/store/account/sign-in-desk';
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
    <SignInDesk title="Sign in or create an account" text="Checking out? You don’t need an account." benefits>
      <SignInForm next={next} mode={one(params.mode) === 'create' ? 'create' : 'sign-in'} />
    </SignInDesk>
  );
}
