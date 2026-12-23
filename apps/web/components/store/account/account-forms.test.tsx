import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AccountNav } from './account-nav';
import { ForgotPasswordForm, ResetPasswordForm } from './password-forms';
import { PasswordForm, ProfileForm } from './profile-forms';
import { SignInForm } from './sign-in-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: () => {}, refresh: () => {}, push: () => {} }),
  usePathname: () => '/account',
}));

/** Every submit button in the server's HTML. */
const submits = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>/g) ?? [];

describe('the account forms', () => {
  // Sent before the page's script runs, a form handled only by script goes as a plain GET: the email and password (or
  // name and phone) would land in the address bar, the browser's history and the server's logs.
  it('can’t be sent before the page’s script runs', () => {
    const profile = { name: 'Sana Iqbal', email: 'sana@example.test', phone: '+923001234567' };
    for (const html of [
      renderToStaticMarkup(<SignInForm next={null} mode="sign-in" />),
      renderToStaticMarkup(<SignInForm next={null} mode="create" />),
      renderToStaticMarkup(<ForgotPasswordForm whatsapp={null} />),
      renderToStaticMarkup(<ResetPasswordForm token="t" />),
      renderToStaticMarkup(<PasswordForm />),
      renderToStaticMarkup(<ProfileForm profile={profile as never} />),
    ]) {
      expect(submits(html).length).toBeGreaterThan(0);
      for (const button of submits(html)) expect(button).toContain('disabled=""');
    }
  });

  it('Sign out waits for the page’s script too: a press before it would do nothing, leaving a shared phone signed in', () => {
    expect(renderToStaticMarkup(<AccountNav name="Sana" detail="sana@example.test" />)).toMatch(
      /<button[^>]*disabled=""[^>]*>Sign out<\/button>/,
    );
  });
});
