'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authPost } from '@/lib/auth-client';

/** Signs out, or says it didn't: on a shared computer, believing you're signed out when you aren't is the risk. */
export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm font-semibold text-bad empty:hidden">
        {failed ? 'That didn’t sign you out. Check your connection and try again.' : ''}
      </p>
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setFailed(false);
          const res = await authPost('sign-out');
          setPending(false);
          if (!res.ok) return setFailed(true);
          router.replace('/admin/sign-in');
          router.refresh();
        }}
      >
        Sign out
      </Button>
    </div>
  );
}
