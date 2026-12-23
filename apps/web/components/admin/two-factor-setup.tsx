'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { encode } from 'uqr';
import { Button } from '@/components/ui/button';
import { groupedKey, qrPath, secretOf } from '@/lib/admin-auth';
import { authPost } from '@/lib/auth-client';
import { Field, FormError } from './auth-card';
import { useAuthForm } from './use-auth-form';
import { useHydrated } from '@/lib/use-hydrated';

type Setup = { totpURI: string; backupCodes: string[] };

/** Quiet zone around the QR code, in modules (the standard asks for 4). */
const BORDER = 4;

function QrCode({ value }: { value: string }) {
  const { path, size } = useMemo(() => {
    const qr = encode(value, { ecc: 'M', border: 0 });
    return { path: qrPath(qr.data, BORDER), size: qr.size + BORDER * 2 };
  }, [value]);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="QR code to scan with your authenticator app"
      className="size-[220px] self-center"
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} className="fill-surface" />
      <path d={path} className="fill-ink" />
    </svg>
  );
}

/**
 * Setting up the authenticator app, once per staff member: confirm the password, scan the code (or type the key), prove
 * it works with a code, then keep the backup codes. Until this is done the admin stays closed.
 */
export function TwoFactorSetup({ next }: { next: string }) {
  const router = useRouter();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [done, setDone] = useState(false);
  const { error, setError, pending, submit } = useAuthForm();
  // A form handled only by script, sent before the script runs, would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');

  if (!setup) {
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) =>
          submit(e, async (form) => {
            const res = await authPost<Setup>('two-factor/enable', { password: form.get('password') });
            if (!res.ok) return setError(res.message);
            setSetup(res.data);
          })
        }
      >
        <p className="text-[15px] text-ink-2">
          The admin needs a code from an authenticator app at every sign-in, as well as your password. You’ll need the
          app on your phone: Google Authenticator, Microsoft Authenticator or Authy all work.
        </p>
        <Field
          id="password"
          name="password"
          label="Your password"
          type="password"
          autoComplete="current-password"
          required
        />
        <FormError message={error} />
        <Button type="submit" disabled={pending || !hydrated}>
          {pending ? 'Starting…' : 'Start set-up'}
        </Button>
      </form>
    );
  }

  if (!done) {
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) =>
          submit(e, async (form) => {
            const res = await authPost('two-factor/verify-totp', { code: String(form.get('code')).replace(/\s/g, '') });
            if (!res.ok) return setError(res.message);
            setDone(true);
          })
        }
      >
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-[15px] text-ink-2">
          <li>Open your authenticator app and add an account.</li>
          <li>Scan this QR code with it.</li>
          <li>Type the 6-digit code it shows below.</li>
        </ol>
        <QrCode value={setup.totpURI} />
        <div className="rounded-[10px] bg-soft px-3.5 py-3 text-sm">
          <p className="text-ink-3">Can’t scan? Enter this key in the app instead:</p>
          <p className="mt-1 font-bold tracking-wide tabular-nums" data-testid="setup-key">
            {groupedKey(secretOf(setup.totpURI))}
          </p>
        </div>
        <Field
          id="code"
          name="code"
          label="Code from your authenticator app"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\s*([0-9]\s*){6}"
          required
        />
        <FormError message={error} />
        <Button type="submit" disabled={pending || !hydrated}>
          {pending ? 'Checking…' : 'Turn on'}
        </Button>
      </form>
    );
  }

  const text = setup.backupCodes.join('\n');
  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-[10px] bg-soft px-3.5 py-3 text-sm font-semibold text-ok" role="status">
        Your authenticator app is set up.
      </p>
      <p className="text-[15px] text-ink-2">
        Keep these backup codes somewhere safe, away from your phone. If you lose the phone, each code signs you in
        once. They won’t be shown again.
      </p>
      <ul aria-label="Backup codes" className="grid grid-cols-2 gap-2 rounded-[10px] border border-line p-3">
        {setup.backupCodes.map((code) => (
          <li key={code} className="font-bold tracking-wide tabular-nums">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopy('copied');
            } catch {
              // No clipboard on an http address, or permission refused: say so, never pretend.
              setCopy('failed');
            }
          }}
        >
          {copy === 'copied' ? 'Copied' : 'Copy codes'}
        </Button>
        <a
          download="readers-planet-backup-codes.txt"
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text + '\n')}`}
          className="inline-flex h-11 items-center rounded-lg border-[1.5px] border-foreground px-3.5 text-sm font-bold hover:bg-foreground hover:text-background"
        >
          Download as a text file
        </a>
      </div>
      <p role="status" className="text-sm font-semibold text-bad empty:hidden">
        {copy === 'failed' ? 'Couldn’t copy the codes here. Download the file, or write them down.' : ''}
      </p>
      <Button
        type="button"
        onClick={() => {
          router.replace(next);
          router.refresh();
        }}
      >
        I’ve saved them, continue
      </Button>
    </div>
  );
}
