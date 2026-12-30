import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/components/store/account/password-forms';
import { SignInDesk } from '@/components/store/account/sign-in-desk';
import { storeConfig } from '@/lib/store';

export const metadata: Metadata = { title: 'Reset your password', robots: { index: false, follow: false } };

/** A forgotten password: a reset link by email. */
export default function ForgotPasswordPage() {
  const { whatsapp } = storeConfig();
  return (
    <SignInDesk
      title="Reset your password"
      text="Enter the email address you signed up with. We’ll send a link to choose a new one."
    >
      <ForgotPasswordForm whatsapp={whatsapp} />
    </SignInDesk>
  );
}
