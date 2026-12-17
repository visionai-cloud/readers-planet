import { describe, expect, it, vi } from 'vitest';
import { sendPrintFile, sendPrintJob } from './print-client';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('sendPrintJob', () => {
  it('returns the job’s number and link secret, or each field’s message', async () => {
    const ok = vi.fn(async () => json(201, { number: 2001, token: 'secret-token-value' }));
    await expect(sendPrintJob({} as never, ok)).resolves.toEqual({
      ok: true,
      number: 2001,
      token: 'secret-token-value',
    });
    expect((ok.mock.calls[0] as unknown as [string])[0]).toBe('/api/v1/print/jobs');
    const bad = async () =>
      json(400, {
        error: { message: 'Invalid', issues: [{ path: 'body.pages', message: 'A spiral book has 24 to 300 pages' }] },
      });
    await expect(sendPrintJob({} as never, bad)).resolves.toEqual({
      ok: false,
      message: 'Check the highlighted fields.',
      errors: { pages: 'A spiral book has 24 to 300 pages' },
    });
    const closed = async () =>
      json(409, { error: { code: 'PRINT_CLOSED', message: 'Print on demand isn’t open yet.' } });
    await expect(sendPrintJob({} as never, closed)).resolves.toMatchObject({
      message: 'Print on demand isn’t open yet.',
    });
  });
});

describe('sendPrintFile', () => {
  it('sends the file as its own bytes with the link secret, and passes on the shop’s reason when refused', async () => {
    const fetchImpl = vi.fn(async () => json(200, {}));
    await sendPrintFile(2001, 'tok', 'interior', new Blob(['%PDF-'], { type: 'application/pdf' }), fetchImpl);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/print/jobs/2001/files/interior?token=tok');
    expect((init.headers as Record<string, string>)['content-type']).toBe('application/pdf');
    const refused = async () => json(400, { error: { message: 'Send the inside pages as one PDF.' } });
    await expect(sendPrintFile(2001, 'tok', 'interior', new Blob(['x']), refused)).resolves.toEqual({
      ok: false,
      message: 'Send the inside pages as one PDF.',
    });
  });
});
