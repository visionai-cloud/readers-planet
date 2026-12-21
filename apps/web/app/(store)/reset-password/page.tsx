import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/components/store/account/password-forms';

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
    <div className="mx-auto flex max-w-[540px] flex-col gap-6 px-4 pt-6 pb-12 lg:pt-12 lg:pb-20">
      <h1 className="font-serif text-[30px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[40px]">
        Choose a new password
      </h1>
      <ResetPasswordForm token={valid} />
    </div>
  );
}
