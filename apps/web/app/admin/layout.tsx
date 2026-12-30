import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

// The admin is never indexed, whatever the store's own setting.
export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s · Readers Planet admin' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#172033' };

/** `data-admin`: the admin's own colours, corners and headline face (globals.css). */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div data-admin className="min-h-dvh bg-soft">
      {children}
    </div>
  );
}
