import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/admin/auth-card';
import { Forbidden, Unavailable } from '@/components/admin/status-pages';
import { TwoFactorSetup } from '@/components/admin/two-factor-setup';
import { currentStaff } from '@/lib/admin-session';

export const metadata: Metadata = { title: 'Set up your authenticator app' };

/** Only for a signed-in staff member without the app yet; everyone else is sent where they belong. */
export default async function TwoFactorPage() {
  const { route } = await currentStaff();
  if (route.kind === 'staff') redirect('/admin');
  if (route.kind === 'redirect' && route.to !== '/admin/two-factor') redirect(route.to);
  if (route.kind === 'forbidden') return <Forbidden />;
  if (route.kind === 'unavailable') return <Unavailable />;

  return (
    <AuthCard title="Set up your authenticator app">
      <TwoFactorSetup />
    </AuthCard>
  );
}
