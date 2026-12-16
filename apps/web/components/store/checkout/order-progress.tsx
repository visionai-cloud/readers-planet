import { CheckIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ProgressStep } from '@/lib/tracking';

/** An order's steps as a timeline: done (ticked), now (ringed), to come, or cancelled. */
export function OrderProgress({ steps }: { steps: ProgressStep[] }) {
  return (
    <ol className="flex flex-col" aria-label="Where your order is">
      {steps.map((s, i) => (
        <li
          key={s.label}
          aria-current={s.state === 'current' ? 'step' : undefined}
          className="relative grid grid-cols-[24px_1fr] gap-3 pb-5 last:pb-0"
        >
          {i < steps.length - 1 && <span aria-hidden className="absolute top-7 bottom-1 left-[11px] w-0.5 bg-line" />}
          <span
            aria-hidden
            className={cn(
              'flex size-6 items-center justify-center rounded-full border-2',
              s.state === 'done' && 'border-ok bg-ok text-surface',
              s.state === 'current' && 'border-marigold bg-marigold-soft',
              s.state === 'upcoming' && 'border-line-strong bg-surface',
              s.state === 'cancelled' && 'border-bad bg-bad text-surface',
            )}
          >
            {s.state === 'done' && <CheckIcon className="size-3.5" strokeWidth={3} />}
            {s.state === 'cancelled' && <XIcon className="size-3.5" strokeWidth={3} />}
          </span>
          <div className="flex min-w-0 flex-col">
            <span className={cn('font-semibold', s.state === 'upcoming' && 'text-ink-3')}>
              {s.label}
              <span className="sr-only">
                {s.state === 'done'
                  ? ' (done)'
                  : s.state === 'current'
                    ? ' (now)'
                    : s.state === 'upcoming'
                      ? ' (to come)'
                      : ''}
              </span>
            </span>
            {s.detail && <span className="text-sm break-words text-ink-2">{s.detail}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}
