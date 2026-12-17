import { describe, expect, it, vi } from 'vitest';
import { submitBookRequest } from './request-client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const input = { title: 'Mushaf', phone: '0300 1234567' };

describe('submitBookRequest', () => {
  it('sends the request as JSON and reports success', async () => {
    const fetchImpl = vi.fn(async () => json(201, { ok: true }));
    await expect(submitBookRequest(input, fetchImpl)).resolves.toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/book-requests');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(input);
  });

  it('puts each field’s message next to it', async () => {
    const fetchImpl = async () =>
      json(400, {
        error: {
          code: 'VALIDATION',
          message: 'Invalid',
          issues: [
            { path: 'body.title', message: 'Enter the title' },
            { path: 'body.phone', message: 'Enter a mobile number, like 0300 1234567' },
          ],
        },
      });
    await expect(submitBookRequest(input, fetchImpl)).resolves.toEqual({
      ok: false,
      message: 'Check the highlighted fields.',
      errors: { title: 'Enter the title', phone: 'Enter a mobile number, like 0300 1234567' },
    });
  });

  it('passes on the shop’s own message (too many requests), and says when the shop can’t be reached', async () => {
    const limited = async () => json(429, { error: { code: 'TOO_MANY_REQUESTS', message: 'Message us on WhatsApp' } });
    await expect(submitBookRequest(input, limited)).resolves.toMatchObject({ message: 'Message us on WhatsApp' });
    const down = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(submitBookRequest(input, down)).resolves.toMatchObject({
      ok: false,
      message: 'The shop can’t be reached. Check your connection and try again.',
    });
    const broken = async () => new Response('<html>', { status: 502 });
    await expect(submitBookRequest(input, broken)).resolves.toMatchObject({
      message: 'Something went wrong on our side. Your request wasn’t sent. Try again in a moment.',
    });
  });
});
