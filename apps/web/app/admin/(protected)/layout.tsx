import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { SignOutButton } from '@/components/admin/sign-out-button';
import { Forbidden, Unavailable } from '@/components/admin/status-pages';
import { staffForPage } from '@/lib/admin-session';

/**
 * Every admin page: the gate's answer (from proxy.ts, which redirects to sign-in or set-up before the page renders),
 * then the admin's own header.
 */
export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  const { route, staff } = await staffForPage();
  if (route.kind === 'redirect') redirect(route.to);
  if (route.kind === 'forbidden') return <Forbidden />;
  if (route.kind === 'unavailable' || !staff) return <Unavailable />;

  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-8">
          <p className="font-serif text-lg font-bold">
            <span translate="no">Readers Planet</span>{' '}
            <span className="font-sans text-sm font-semibold text-ink-3">Admin</span>
          </p>
          <div className="flex items-center gap-3">
            <span className="text-sm text-ink-2">{staff.name}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1280px] px-4 py-8 lg:px-8">{children}</main>
    </>
  );
}
