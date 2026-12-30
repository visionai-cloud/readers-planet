'use client';

import { formatPakistaniMobile } from '@rp/shared';
import {
  CUSTOMER_PASSWORD_MAX,
  CUSTOMER_PASSWORD_MIN,
  profilePatchSchema,
  type AccountProfile,
} from '@rp/shared/account';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { SaveStatus, TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { Button } from '@/components/ui/button';
import { accountAuth, accountSend } from '@/lib/account-client';
import { refreshAccount } from '@/lib/use-account';
import { useHydrated } from '@/lib/use-hydrated';
import { AccountSection } from './account-section';

/** The customer's name and mobile number (checkout and new addresses start from them); the email is shown as is. */
export function ProfileForm({ profile }: { profile: AccountProfile }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone ? formatPakistaniMobile(profile.phone) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // A form handled only by script, sent before the script runs, would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    setSaved(null);
    const parsed = profilePatchSchema.safeParse({ name, phone });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      setErrors(found);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setErrors({});
    setPending(true);
    const res = await accountSend<AccountProfile>('PATCH', '', parsed.data);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    setSaved('Saved.');
    await refreshAccount();
    router.refresh();
  };

  return (
    <AccountSection title="Your details">
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField
            id="name"
            label="Your name"
            autoComplete="name"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
          />
          <TextField
            id="phone"
            label="Mobile number (optional)"
            hint="For delivery. Checkout fills it in for you."
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="03XX XXXXXXX"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={errors.phone}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-bold">Email address</span>
          <span className="break-words text-ink-3">{profile.email}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || !hydrated}>
            {pending ? 'Saving…' : 'Save details'}
          </Button>
          <SaveStatus error={error} saved={saved} />
        </div>
      </form>
    </AccountSection>
  );
}

/** A new password, with the current one. Other browsers signed in to the account are signed out. */
export function PasswordForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // A form handled only by script, sent before the script runs, would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const formEl = e.currentTarget;
    const data = new FormData(formEl);
    const currentPassword = String(data.get('currentPassword') ?? '');
    const newPassword = String(data.get('newPassword') ?? '');
    setError(null);
    setSaved(null);
    const found: Record<string, string> = {};
    if (!currentPassword) found.currentPassword = 'Enter your current password';
    if (newPassword.length < CUSTOMER_PASSWORD_MIN || newPassword.length > CUSTOMER_PASSWORD_MAX) {
      found.newPassword = `Use ${CUSTOMER_PASSWORD_MIN} to ${CUSTOMER_PASSWORD_MAX} characters`;
    }
    setErrors(found);
    if (Object.keys(found).length) return focusFirstError();
    setPending(true);
    const res = await accountAuth('change-password', { currentPassword, newPassword, revokeOtherSessions: true });
    setPending(false);
    if (!res.ok) {
      if (res.code === 'INVALID_PASSWORD') setErrors({ currentPassword: res.message });
      setError(res.message);
      focusFirstError();
      return;
    }
    formEl.reset();
    setSaved('Password changed. Other browsers signed in to your account have been signed out.');
  };

  return (
    <AccountSection title="Change password">
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField
            id="currentPassword"
            label="Current password"
            type="password"
            autoComplete="current-password"
            maxLength={CUSTOMER_PASSWORD_MAX}
            error={errors.currentPassword}
          />
          <TextField
            id="newPassword"
            label="New password"
            type="password"
            autoComplete="new-password"
            hint={`At least ${CUSTOMER_PASSWORD_MIN} characters.`}
            maxLength={CUSTOMER_PASSWORD_MAX}
            error={errors.newPassword}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="outline" disabled={pending || !hydrated}>
            {pending ? 'Changing…' : 'Change password'}
          </Button>
          <SaveStatus error={error} saved={saved} />
        </div>
      </form>
    </AccountSection>
  );
}
