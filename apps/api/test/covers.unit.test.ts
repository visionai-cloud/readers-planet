import { describe, expect, it, vi } from 'vitest';
import { coverPathFor, imageKind, supabaseCoverStore } from '../src/catalog/covers';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);

describe('imageKind', () => {
  it('tells the image type from the file itself, not its name or claimed type', () => {
    expect(imageKind(JPEG)).toBe('jpeg');
    expect(imageKind(PNG)).toBe('png');
    expect(imageKind(WEBP)).toBe('webp');
    expect(imageKind(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(imageKind(Buffer.from('GIF89a'))).toBeNull();
    expect(imageKind(Buffer.from('RIFF\0\0\0\0WAVEfmt '))).toBeNull();
    expect(imageKind(Buffer.alloc(0))).toBeNull();
  });
});

describe('coverPathFor', () => {
  it('names a cover by its edition and its content, so a new image gets a new address (no stale caches)', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(coverPathFor(id, JPEG, 'jpeg')).toMatch(new RegExp(`^editions/${id}/[0-9a-f]{16}\\.jpg$`));
    expect(coverPathFor(id, PNG, 'png')).toMatch(/\.png$/);
    expect(coverPathFor(id, JPEG, 'jpeg')).toBe(coverPathFor(id, JPEG, 'jpeg'));
    expect(coverPathFor(id, JPEG, 'jpeg')).not.toBe(coverPathFor(id, Buffer.concat([JPEG, Buffer.from([1])]), 'jpeg'));
  });
});

describe('supabaseCoverStore', () => {
  it('uploads to the covers bucket with the server key, cached for a day (so a removed cover goes soon)', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    const store = supabaseCoverStore({ url: 'https://abc.supabase.co/', serviceKey: 'service-key', fetchImpl });
    await store.put('editions/e1/abc.jpg', JPEG, 'image/jpeg');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/storage/v1/object/covers/editions/e1/abc.jpg');
    expect(init.method).toBe('POST');
    const headers = new Headers(init.headers);
    expect(headers.get('authorization')).toBe('Bearer service-key');
    expect(headers.get('content-type')).toBe('image/jpeg');
    expect(headers.get('x-upsert')).toBe('true');
    expect(headers.get('cache-control')).toBe('max-age=86400');
  });

  it('removes a stored cover with the server key', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    const store = supabaseCoverStore({ url: 'https://abc.supabase.co', serviceKey: 'service-key', fetchImpl });
    await store.remove('editions/e1/abc.jpg');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/storage/v1/object/covers/editions/e1/abc.jpg');
    expect(init.method).toBe('DELETE');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer service-key');
  });

  it("fails loudly when Storage refuses, without echoing Storage's answer or the key", async () => {
    const fetchImpl = async () => new Response('{"message":"invalid signature service-key"}', { status: 403 });
    const store = supabaseCoverStore({ url: 'https://abc.supabase.co', serviceKey: 'service-key', fetchImpl });
    const error = await store.put('editions/e1/abc.jpg', JPEG, 'image/jpeg').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).toMatch(/403/);
    expect(String(error)).not.toMatch(/service-key/);
  });
});
