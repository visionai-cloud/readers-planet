import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/admin/auth-card';
import { Forbidden, Unavailable } from '@/components/admin/status-pages';
import { TwoFactorSetup } from '@/components/admin/two-factor-setup';
import { adminGate, safeNext } from '@/lib/admin-auth';
import { currentStaff } from '@/lib/admin-session';

export const metadata: Metadata = { title: 'Set up your authenticator app' };

/** Only for a signed-in staff member without the app yet; everyone else is sent where they belong. */
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function TwoFactorPage({ searchParams }: Props) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === 'string' ? sp.next : undefined);
  const { route } = await currentStaff();
  if (route.kind === 'staff') redirect(next);
  // Signed out meanwhile, or asked to sign in again: keep where they were heading.
  if (route.kind === 'redirect' && route.to !== '/admin/two-factor') {
    const decision = adminGate(route, next);
    if (decision.kind === 'redirect') redirect(decision.to);
  }
  if (route.kind === 'forbidden') return <Forbidden />;
  if (route.kind === 'unavailable') return <Unavailable />;

  return (
    <AuthCard title="Set up your authenticator app">
      <TwoFactorSetup next={next} />
    </AuthCard>
  );
}
