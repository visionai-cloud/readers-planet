import { isIPv6 } from 'node:net';

/**
 * Attempts per key in a sliding window, in memory (one API process per environment; a restart clears it, which only
 * gives a guesser a fresh window). An attempt is counted when it starts, so attempts sent together can't all slip
 * through; one that succeeded is given back. Old keys are swept in one pass once there are many.
 */
export class AttemptLimiter {
  readonly #max: number;
  readonly #windowMs: number;
  readonly #now: () => number;
  readonly #maxKeys: number;
  readonly #attempts = new Map<string, number[]>();

  constructor({
    max,
    windowMs,
    now = Date.now,
    maxKeys = 10_000,
  }: {
    max: number;
    windowMs: number;
    now?: () => number;
    maxKeys?: number;
  }) {
    this.#max = max;
    this.#windowMs = windowMs;
    this.#now = now;
    this.#maxKeys = maxKeys;
  }

  #recent(key: string): number[] {
    const since = this.#now() - this.#windowMs;
    const kept = (this.#attempts.get(key) ?? []).filter((t) => t > since);
    if (kept.length) this.#attempts.set(key, kept);
    else this.#attempts.delete(key);
    return kept;
  }

  blocked(key: string): boolean {
    return this.#recent(key).length >= this.#max;
  }

  /** Counts an attempt now; false (and not counted) when the key has used its attempts. */
  take(key: string): boolean {
    if (this.#attempts.size >= this.#maxKeys) for (const k of [...this.#attempts.keys()]) this.#recent(k);
    const recent = this.#recent(key);
    if (recent.length >= this.#max) return false;
    this.#attempts.set(key, [...recent, this.#now()]);
    return true;
  }

  /** The latest attempt succeeded: it doesn't count. */
  giveBack(key: string): void {
    const recent = this.#recent(key);
    recent.pop();
    if (recent.length) this.#attempts.set(key, recent);
    else this.#attempts.delete(key);
  }

  /** Keys being counted (for tests). */
  get size(): number {
    return this.#attempts.size;
  }
}

/** A client address for limits: an IPv6 network (/64) counts as one, since one device can move inside it. */
export function addressKey(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1]!;
  if (!isIPv6(ip)) return ip;
  const [head = '', tail = ''] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = ip.includes('::') ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}
