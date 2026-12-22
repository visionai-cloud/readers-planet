import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('the account in the browser', () => {
  it('stops checking when the API can’t be reached, so hearts work from this browser meanwhile', async () => {
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const { heartWaits, readAccount, refreshAccount } = await import('./use-account');
    // Asking: a press can't tell yet whether the book is saved.
    expect(heartWaits(readAccount())).toBe(true);
    await refreshAccount();
    expect(readAccount()).toMatchObject({ status: 'loading', checking: false });
    expect(heartWaits(readAccount())).toBe(false);
  });

  it('lets the heart work once it knows who is signed in', async () => {
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ customer: null, wishlist: [] }), { status: 200 })),
    );
    const { heartWaits, readAccount, refreshAccount } = await import('./use-account');
    await refreshAccount();
    expect(readAccount().status).toBe('signed-out');
    expect(heartWaits(readAccount())).toBe(false);
  });
});
