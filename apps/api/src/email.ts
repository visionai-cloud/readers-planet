import { appendFile } from 'node:fs/promises';

// Email to customers: password resets for now. Resend in production (its HTTP API, no SDK); a local outbox file in
// development and tests, which the end-to-end tests read. Without either, nothing is sent and the store says so.

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(message: EmailMessage): Promise<void>;
}

export const RESEND_URL = 'https://api.resend.com/emails';

/**
 * Sends through Resend. `from` is a verified sender, like "Readers Planet <hello@readersplanet.pk>". `url` is Resend's
 * own except in end-to-end tests (a stand-in).
 */
export function resendMailer(apiKey: string, from: string, fetchImpl: typeof fetch = fetch, url = RESEND_URL): Mailer {
  return {
    async send(message) {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, ...message }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Resend refused the email: ${res.status} ${(await res.text()).slice(0, 300)}`);
    },
  };
}

/** Development and tests only: each message is one JSON line in `file`. */
export const outboxMailer = (file: string): Mailer => ({
  send: (message) => appendFile(file, `${JSON.stringify({ ...message, sentAt: new Date().toISOString() })}\n`),
});

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The password reset email: who it is for, the link (valid for an hour), and what to do if they didn't ask. */
export function passwordResetEmail(to: string, name: string, url: string): EmailMessage {
  const first = name.trim().split(/\s+/)[0] || 'there';
  const lines = [
    `Hi ${first},`,
    'Someone asked to reset the password for your Readers Planet account. To choose a new one, open this link within an hour:',
    url,
    'If it wasn’t you, ignore this email: your password stays the same.',
  ];
  return {
    to,
    subject: 'Reset your Readers Planet password',
    text: `${lines.join('\n\n')}\n`,
    html: [
      `<p>${escapeHtml(lines[0]!)}</p>`,
      `<p>${escapeHtml(lines[1]!)}</p>`,
      `<p><a href="${escapeHtml(url)}">Choose a new password</a></p>`,
      `<p>${escapeHtml(lines[3]!)}</p>`,
    ].join('\n'),
  };
}
