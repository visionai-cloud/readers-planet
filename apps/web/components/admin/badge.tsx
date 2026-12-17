import type { BadgeTone } from '@/lib/admin-orders';
import { cn } from '@/lib/utils';

const TONE: Record<BadgeTone, string> = {
  ok: 'bg-ok-soft text-ok-ink',
  warn: 'bg-marigold-soft text-marigold-ink',
  info: 'bg-info-soft text-info',
  neutral: 'bg-soft text-ink-2',
  bad: 'bg-bad-soft text-bad',
};

/** A state in the admin's lists (design: admin.css .pill): a dot and its words, the words carrying the meaning. */
export function Badge({ tone, children }: { tone: BadgeTone; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex h-[22px] items-center gap-1.5 rounded-full px-2 text-xs font-bold whitespace-nowrap',
        TONE[tone],
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}
