import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AdminNav } from '@/components/admin/admin-nav';
import { SignOutButton } from '@/components/admin/sign-out-button';
import { Forbidden, Unavailable } from '@/components/admin/status-pages';
import { currentStaff } from '@/lib/admin-session';

/** Every admin page: the API's answer for this request (sign-in, set-up, staff only), then the admin's own header. */
export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  const { route, staff } = await currentStaff();
  if (route.kind === 'redirect') redirect(route.to);
  if (route.kind === 'forbidden') return <Forbidden />;
  if (route.kind === 'unavailable' || !staff) return <Unavailable />;

  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-surface px-4 py-3 font-bold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <p className="font-serif text-lg font-bold">
              <span translate="no">Readers Planet</span>{' '}
              <span className="font-sans text-sm font-semibold text-ink-3">Admin</span>
            </p>
            <AdminNav />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-ink-2">{staff.name}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[1280px] px-4 py-8 lg:px-8">
        {children}
      </main>
    </>
  );
}
