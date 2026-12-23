import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SignInForm } from './sign-in-form';
import { TwoFactorSetup } from './two-factor-setup';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => {}, refresh: () => {} }) }));

/** Every submit button in the server's HTML. */
const submits = (html: string) => html.match(/<button[^>]*type="submit"[^>]*>/g) ?? [];

describe('the staff sign-in forms', () => {
  // Sent before the page's script runs, a form handled only by script goes as a plain GET: the email and password, or
  // the code, would land in the address bar, the browser's history and the server's logs.
  it('can’t be sent before the page’s script runs', () => {
    for (const html of [
      renderToStaticMarkup(<SignInForm next="/admin" again={false} />),
      renderToStaticMarkup(<TwoFactorSetup next="/admin" />),
    ]) {
      expect(submits(html).length).toBeGreaterThan(0);
      for (const button of submits(html)) expect(button).toContain('disabled=""');
    }
  });
});
