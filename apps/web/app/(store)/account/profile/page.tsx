import type { AccountProfile } from '@rp/shared/account';
import type { Metadata } from 'next';
import { PasswordForm, ProfileForm } from '@/components/store/account/profile-forms';
import { accountGet } from '@/lib/account-server';
import { PROFILE_HREF } from '@/lib/routes';

export const metadata: Metadata = { title: 'Profile', robots: { index: false, follow: false } };

/** The customer's name, mobile number and password. */
export default async function ProfilePage() {
  const profile = await accountGet<AccountProfile>('', PROFILE_HREF);
  return (
    <>
      <h1 className="font-serif text-[30px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[40px]">Profile</h1>
      <ProfileForm profile={profile} />
      <PasswordForm />
    </>
  );
}
