'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const EVERY = 20 * 60_000;

/**
 * Asks the API from the browser now and then, so the browser receives the renewed session cookie (Better Auth renews a
 * session in use hourly; renewals from the server's own checks never reach the browser). Signed out meanwhile: the page
 * refreshes and its check sends the person to sign-in.
 */
export function KeepAlive() {
  const router = useRouter();
  useEffect(() => {
    const ping = async () => {
      const res = await fetch('/api/v1/admin/me', { cache: 'no-store' }).catch(() => null);
      if (res && res.status !== 200) router.refresh();
    };
    void ping();
    const timer = setInterval(ping, EVERY);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
