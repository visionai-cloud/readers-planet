import { CheckIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ProgressStep } from '@/lib/tracking';

/**
 * An order's steps as a timeline: done (ticked), now (ringed), to come, or cancelled. `wide`: across the page on
 * desktop (design: TrackOrder.dc.html), the line green as far as the order has got.
 */
export function OrderProgress({ steps, wide = false }: { steps: ProgressStep[]; wide?: boolean }) {
  return (
    <ol
      className={cn('flex flex-col', wide && 'lg:grid lg:auto-cols-fr lg:grid-flow-col')}
      aria-label="Where your order is"
    >
      {steps.map((s, i) => (
        <li
          key={s.label}
          aria-current={s.state === 'current' ? 'step' : undefined}
          className={cn(
            'relative grid grid-cols-[24px_1fr] gap-3 pb-5 last:pb-0',
            wide && 'lg:flex lg:flex-col lg:gap-2 lg:pr-3 lg:pb-0',
          )}
        >
          {i < steps.length - 1 && (
            <span
              aria-hidden
              className={cn(
                'absolute top-7 bottom-1 left-[11px] w-0.5 bg-line',
                wide && 'lg:top-[11px] lg:right-0 lg:bottom-auto lg:left-8 lg:h-0.5 lg:w-auto',
                wide && s.state === 'done' && steps[i + 1]?.state !== 'upcoming' && 'lg:bg-ok',
              )}
            />
          )}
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
