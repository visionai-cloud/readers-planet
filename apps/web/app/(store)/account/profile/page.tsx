import type { Metadata } from 'next';
import { AccountTitle } from '@/components/store/account/account-section';
import { PasswordForm, ProfileForm } from '@/components/store/account/profile-forms';
import { customerFor } from '@/lib/account-server';
import { PROFILE_HREF } from '@/lib/routes';

export const metadata: Metadata = { title: 'Profile', robots: { index: false, follow: false } };

/** The customer's name, mobile number and password. */
export default async function ProfilePage() {
  const profile = await customerFor(PROFILE_HREF);
  return (
    <>
      <AccountTitle>Profile</AccountTitle>
      <ProfileForm profile={profile} />
      <PasswordForm />
    </>
  );
}
