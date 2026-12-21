import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/components/store/account/password-forms';
import { storeConfig } from '@/lib/store';

export const metadata: Metadata = { title: 'Reset your password', robots: { index: false, follow: false } };

/** A forgotten password: a reset link by email. */
export default function ForgotPasswordPage() {
  const { whatsapp } = storeConfig();
  return (
    <div className="mx-auto flex max-w-[540px] flex-col gap-6 px-4 pt-6 pb-12 lg:pt-12 lg:pb-20">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-serif text-[30px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[40px]">
          Reset your password
        </h1>
        <p className="text-ink-2">Enter the email address you signed up with. We’ll send a link to choose a new one.</p>
      </div>
      <ForgotPasswordForm whatsapp={whatsapp} />
    </div>
  );
}
