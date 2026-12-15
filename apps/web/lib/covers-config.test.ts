import { afterEach, describe, expect, it, vi } from 'vitest';
import { coverUrl } from './covers';

const BASE = 'https://example.supabase.co/storage/v1/object/public/covers/';

async function loadConfig(value: string | undefined) {
  vi.resetModules();
  vi.stubEnv('COVERS_BASE_URL', value);
  return (await import('../next.config')).default;
}

afterEach(() => vi.unstubAllEnvs());

describe('next.config covers', () => {
  it('bakes the build-time covers URL into the app, so cover links and the image allow-list always agree', async () => {
    const config = await loadConfig(BASE);
    expect(config.env?.COVERS_BASE_URL).toBe(BASE);

    const pattern = config.images?.remotePatterns?.[0];
    const url = new URL(coverUrl('ab/c.jpg', config.env?.COVERS_BASE_URL)!);
    expect(pattern).toMatchObject({ protocol: 'https', hostname: url.hostname });
    expect(url.pathname.startsWith((pattern as { pathname: string }).pathname.replace('/**', '/'))).toBe(true);
  });

  it('allows no image host, and bakes in an empty URL, when built without one', async () => {
    const config = await loadConfig(undefined);
    expect(config.env?.COVERS_BASE_URL).toBe('');
    expect(config.images?.remotePatterns).toEqual([]);
  });
});
