import type { BadgeTone } from '@/lib/account';
import { cn } from '@/lib/utils';

/** Where something has got to, stamped on it: red while it is under way, green once it has arrived, grey when it won't. */
export function StatusStamp({ tone, children }: { tone: BadgeTone; children: string }) {
  return (
    <span
      className={cn(
        'inline-block max-w-[172px] -rotate-2 rounded-[7px] border-[2.2px] border-current px-3 py-1.5 text-center text-[13.5px] leading-[1.15] font-extrabold tracking-[0.02em] text-balance uppercase outline-[1.2px] -outline-offset-[5.5px] outline-current outline-solid',
        tone === 'ok' ? 'text-ok' : tone === 'neutral' ? 'text-ink-3' : 'text-brand',
      )}
    >
      {children}
    </span>
  );
}
