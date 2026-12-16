import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/admin/auth-card';
import { SignInForm } from '@/components/admin/sign-in-form';
import { safeNext } from '@/lib/admin-auth';
import { currentStaff } from '@/lib/admin-session';

export const metadata: Metadata = { title: 'Sign in' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SignInPage({ searchParams }: Props) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === 'string' ? sp.next : undefined);
  const { route } = await currentStaff();
  // Already in: go on. Signed in but the app isn't set up: set it up.
  if (route.kind === 'staff') redirect(next);
  if (route.kind === 'redirect' && route.to === '/admin/two-factor')
    redirect(`${route.to}?${new URLSearchParams({ next })}`);

  return (
    <AuthCard title="Staff sign-in">
      <SignInForm next={next} again={sp.again === '1'} />
    </AuthCard>
  );
}
