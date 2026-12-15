import { normalizePakistaniMobile } from '@rp/shared';

/**
 * Store facts that come from the client, read from the server's environment. Anything not configured is left off
 * the page rather than shown as a placeholder (CLAUDE.md: never invent store facts).
 */
export function storeConfig(env: Record<string, string | undefined> = process.env) {
  const raw = env.WHATSAPP_NUMBER?.trim();
  const whatsapp = raw ? normalizePakistaniMobile(raw) : null;
  if (raw && !whatsapp) throw new Error(`WHATSAPP_NUMBER is not a Pakistani mobile number: ${raw}`);
  return { whatsapp };
}

/** A wa.me link that opens a chat with `text` already typed. `number` is E.164. */
export const whatsappHref = (number: string, text: string) =>
  `https://wa.me/${number.replace(/^\+/, '')}?text=${encodeURIComponent(text)}`;

/** The first words of every WhatsApp message started from the site. */
export const WHATSAPP_GREETING = 'Hi Readers Planet, I have a question: ';
