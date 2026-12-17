import { describe, expect, it, vi } from 'vitest';
import { receiptKind } from '../src/payments/payments';
import { fileExtension, supabaseBucket } from '../src/storage';

describe('receiptKind', () => {
  it('reads a photo or PDF from its first bytes, and nothing else', () => {
    expect(receiptKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(receiptKind(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe('png');
    expect(receiptKind(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]))).toBe('webp');
    expect(receiptKind(Buffer.from('%PDF-1.7\n'))).toBe('pdf');
    expect(receiptKind(Buffer.from('<svg/>'))).toBeNull();
    expect(receiptKind(Buffer.from('%PD'))).toBeNull();
  });
});

describe('supabaseBucket', () => {
  it('signs a short-lived link to a private file with the server key', async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ signedURL: '/object/sign/receipts/orders/10001/abc.jpg?token=xyz' }),
    );
    const bucket = supabaseBucket({ url: 'https://abc.supabase.co/', serviceKey: 'k', bucket: 'receipts', fetchImpl });
    await expect(bucket.signedUrl('orders/10001/abc.jpg', 300)).resolves.toBe(
      'https://abc.supabase.co/storage/v1/object/sign/receipts/orders/10001/abc.jpg?token=xyz',
    );
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/storage/v1/object/sign/receipts/orders/10001/abc.jpg');
    expect(JSON.parse(String(init.body))).toEqual({ expiresIn: 300 });
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer k');
  });
});

describe('fileExtension', () => {
  it('names a stored file by its kind, JPEG as .jpg', () => {
    expect(['jpeg', 'png', 'webp', 'pdf'].map(fileExtension)).toEqual(['jpg', 'png', 'webp', 'pdf']);
  });
});
