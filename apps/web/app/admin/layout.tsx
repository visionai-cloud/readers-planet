import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// The admin is never indexed, whatever the store's own setting.
export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s · Readers Planet admin' },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh bg-soft">{children}</div>;
}
