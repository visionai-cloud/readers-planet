import { AuthCard } from './auth-card';
import { SignOutButton } from './sign-out-button';

/** Signed in, but not with a staff account. */
export function Forbidden() {
  return (
    <AuthCard title="This area is for staff">
      <p className="text-[15px] text-ink-2">
        You’re signed in with an account that isn’t a staff account. Sign out, then sign in with your staff email.
      </p>
      <SignOutButton />
    </AuthCard>
  );
}

/** The API didn't answer as expected: not the same as being signed out. */
export function Unavailable() {
  return (
    <AuthCard title="The admin can’t be reached">
      <p className="text-[15px] text-ink-2">
        The store’s server isn’t answering right now. Wait a moment, then reload this page.
      </p>
    </AuthCard>
  );
}
