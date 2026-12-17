import { normalizePakistaniMobile } from '@rp/shared';

type Env = Record<string, string | undefined>;

function readWhatsapp(env: Env): { whatsapp: string | null; problem?: string } {
  const raw = env.WHATSAPP_NUMBER?.trim();
  if (!raw) return { whatsapp: null };
  const whatsapp = normalizePakistaniMobile(raw);
  return whatsapp
    ? { whatsapp }
    : { whatsapp: null, problem: `WHATSAPP_NUMBER is not a Pakistani mobile number: ${raw}` };
}

/**
 * Store facts that come from the client, read from the server's environment. Anything not configured is left off
 * the page rather than shown as a placeholder (CLAUDE.md: never invent store facts). Never throws while rendering:
 * a bad value is caught at startup by checkStoreConfig().
 */
export function storeConfig(env: Env = process.env) {
  const { whatsapp, problem } = readWhatsapp(env);
  if (problem) console.error(problem);
  return { whatsapp };
}

/** Called once when the server starts (instrumentation.ts): a bad value stops it, so a typo fails the deploy. */
export function checkStoreConfig(env: Env = process.env): void {
  const { problem } = readWhatsapp(env);
  if (problem) throw new Error(problem);
}

/** A wa.me link that opens a chat with `text` already typed. `number` is E.164. */
export const whatsappHref = (number: string, text: string) =>
  `https://wa.me/${number.replace(/^\+/, '')}?text=${encodeURIComponent(text)}`;

/**
 * The first words of a WhatsApp message started from the site: about what the shopper is looking at when the page
 * names it ("I have a question about Home Fire by Kamila Shamsie"), else a general question.
 */
export const whatsappText = (topic?: string | null) => `Hi Readers Planet, ${topic?.trim() || 'I have a question'}: `;

export const WHATSAPP_GREETING = whatsappText();

/** A page names what a WhatsApp question would be about with `<span hidden data-whatsapp-topic="…" />`. */
export const WHATSAPP_TOPIC = 'data-whatsapp-topic';
