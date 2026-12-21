import { describe, expect, it, vi } from 'vitest';
import { accountAuth, accountAuthMessage, accountSend, afterSignIn } from './account-client';

const reply = (status: number, body?: unknown) =>
  vi.fn(async () =>
    body === undefined ? new Response(null, { status }) : new Response(JSON.stringify(body), { status }),
  ) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

describe('accountAuthMessage', () => {
  it('says what to do for each sign-in problem', () => {
    expect(accountAuthMessage(401, 'INVALID_EMAIL_OR_PASSWORD')).toBe(
      'That email and password don’t match. Check both, or reset your password.',
    );
    expect(accountAuthMessage(422, 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL')).toMatch(/^An account already uses/);
    expect(accountAuthMessage(400, 'RESET_PASSWORD_DISABLED')).toMatch(/WhatsApp/);
    expect(accountAuthMessage(429, 'INVALID_EMAIL_OR_PASSWORD')).toBe(
      'Too many tries. Wait a few minutes, then try again.',
    );
    expect(accountAuthMessage(500, null)).toBe('Something went wrong on our side. Try again in a moment.');
  });
});

describe('accountAuth', () => {
  it('posts JSON to the customer sign-in and returns its answer', async () => {
    const fetchImpl = reply(200, { token: 't' });
    expect(await accountAuth('sign-in/email', { email: 'a@x.pk', password: 'p' }, fetchImpl)).toEqual({
      ok: true,
      data: { token: 't' },
    });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/account/auth/sign-in/email');
    expect(JSON.parse(init.body as string)).toEqual({ email: 'a@x.pk', password: 'p' });
  });

  it('turns a refusal into words, keeping the code', async () => {
    const res = await accountAuth('sign-in/email', {}, reply(401, { code: 'INVALID_EMAIL_OR_PASSWORD' }));
    expect(res).toMatchObject({ ok: false, code: 'INVALID_EMAIL_OR_PASSWORD', status: 401 });
  });

  it('gives the server’s own words for a sign-up it refuses (the form checks the same rules)', async () => {
    const res = await accountAuth(
      'sign-up/email',
      {},
      reply(400, { code: 'INVALID_SIGN_UP', message: 'Enter your name' }),
    );
    expect(res).toMatchObject({ ok: false, message: 'Enter your name.' });
  });

  it('says when the shop can’t be reached', async () => {
    const down = vi.fn(async () => {
      throw new TypeError('offline');
    }) as unknown as typeof fetch;
    expect(await accountAuth('sign-out', {}, down)).toMatchObject({ ok: false, message: /can’t be reached/ });
  });
});

describe('accountSend', () => {
  it('reads an empty 204 as done', async () => {
    expect(await accountSend('PUT', 'wishlist/dune', undefined, reply(204))).toEqual({ ok: true, data: undefined });
  });

  it('puts each field’s problem next to it', async () => {
    const res = await accountSend(
      'POST',
      'addresses',
      {},
      reply(400, { error: { code: 'VALIDATION', message: 'x', issues: [{ path: 'body.phone', message: 'Bad' }] } }),
    );
    expect(res).toEqual({
      ok: false,
      message: 'Check the highlighted fields.',
      errors: { phone: 'Bad' },
      status: 400,
      code: 'VALIDATION',
    });
  });

  it('gives the API’s own message for a known state, and a general one for a server failure or sign-out', async () => {
    const taken = { error: { code: 'TOO_MANY_ADDRESSES', message: 'You can save up to 10 addresses.' } };
    expect(await accountSend('POST', 'addresses', {}, reply(409, taken))).toMatchObject({
      message: 'You can save up to 10 addresses.',
    });
    expect(await accountSend('PATCH', '', {}, reply(500, { error: { message: 'stack' } }))).toMatchObject({
      message: 'Something went wrong on our side. Try again in a moment.',
    });
    expect(await accountSend('PATCH', '', {}, reply(401, { error: { code: 'UNAUTHENTICATED' } }))).toMatchObject({
      message: 'You’ve been signed out. Sign in again, then try once more.',
    });
  });
});

describe('afterSignIn', () => {
  it('returns to a page of the store, else the account', () => {
    expect(afterSignIn('/checkout')).toBe('/checkout');
    expect(afterSignIn('/books/dune?edition=x')).toBe('/books/dune?edition=x');
    expect(afterSignIn(null)).toBe('/account');
    expect(afterSignIn('https://evil.example')).toBe('/account');
    expect(afterSignIn('//evil.example')).toBe('/account');
    expect(afterSignIn('/\\evil.example')).toBe('/account');
    expect(afterSignIn('/sign-in?next=/x')).toBe('/account');
    expect(afterSignIn('/reset-password')).toBe('/account');
  });

  it('never leads off the store, however the address is disguised', () => {
    // Browsers drop tabs and newlines from addresses: `/\t/evil.com` would become `//evil.com`.
    for (const next of [
      '/\t/evil.com',
      '/\n/evil.com',
      '/\r/evil.com',
      '/%09/evil.com',
      '\\evil.com',
      '/\\/evil.com',
    ]) {
      expect(afterSignIn(next), JSON.stringify(next)).toBe(next === '/%09/evil.com' ? '/%09/evil.com' : '/account');
    }
    // The page asked for keeps its query and fragment.
    expect(afterSignIn('/books?language=ur#top')).toBe('/books?language=ur#top');
  });
});
