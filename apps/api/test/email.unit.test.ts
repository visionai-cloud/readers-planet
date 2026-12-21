import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { outboxMailer, passwordResetEmail, resendMailer } from '../src/email';

describe('passwordResetEmail', () => {
  it('greets by first name and gives the link, in text and HTML', () => {
    const m = passwordResetEmail(
      'a@example.com',
      'Ayesha Khan',
      'https://x.pk/api/account/auth/reset-password/t?a=1&b=2',
    );
    expect(m.to).toBe('a@example.com');
    expect(m.subject).toBe('Reset your Readers Planet password');
    expect(m.text).toContain('Hi Ayesha,');
    expect(m.text).toContain('https://x.pk/api/account/auth/reset-password/t?a=1&b=2');
    expect(m.html).toContain('href="https://x.pk/api/account/auth/reset-password/t?a=1&amp;b=2"');
  });

  it('escapes a name that looks like HTML', () => {
    expect(passwordResetEmail('a@example.com', '<b>Ali</b>', 'https://x.pk').html).toContain(
      'Hi &lt;b&gt;Ali&lt;/b&gt;,',
    );
  });
});

describe('resendMailer', () => {
  const message = { to: 'a@example.com', subject: 'S', text: 'T', html: '<p>T</p>' };

  it('posts the message with the key and sender', async () => {
    const fetchImpl = vi.fn(async () => new Response('{"id":"1"}', { status: 200 }));
    await resendMailer('re_key', 'Readers Planet <hello@x.pk>', fetchImpl).send(message);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer re_key');
    expect(JSON.parse(init.body as string)).toEqual({ from: 'Readers Planet <hello@x.pk>', ...message });
  });

  it('fails when Resend refuses, so the error is logged rather than lost', async () => {
    const fetchImpl = vi.fn(async () => new Response('domain not verified', { status: 403 }));
    await expect(resendMailer('re_key', 'x@x.pk', fetchImpl).send(message)).rejects.toThrow(/403 domain not verified/);
  });
});

describe('outboxMailer', () => {
  it('appends one JSON line per message', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'outbox-')), 'mail.jsonl');
    const mailer = outboxMailer(file);
    await mailer.send({ to: 'a@x.pk', subject: '1', text: '', html: '' });
    await mailer.send({ to: 'b@x.pk', subject: '2', text: '', html: '' });
    const lines = readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    expect(lines.map((l) => [l.to, l.subject])).toEqual([
      ['a@x.pk', '1'],
      ['b@x.pk', '2'],
    ]);
  });
});
