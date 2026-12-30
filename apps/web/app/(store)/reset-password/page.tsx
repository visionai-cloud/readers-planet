import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/components/store/account/password-forms';
import { SignInDesk } from '@/components/store/account/sign-in-desk';

export const metadata: Metadata = { title: 'Choose a new password', robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ token?: string | string[]; error?: string | string[] }> };

/**
 * From the reset email: the API checks the link and sends the browser here with its token, or with `error` when the
 * link has expired or was used.
 */
export default async function ResetPasswordPage({ searchParams }: Props) {
  const { token, error } = await searchParams;
  const valid = typeof token === 'string' && token.length > 0 && token.length <= 200 && !error ? token : null;
  return (
    <SignInDesk title="Choose a new password">
      <ResetPasswordForm token={valid} />
    </SignInDesk>
  );
}
