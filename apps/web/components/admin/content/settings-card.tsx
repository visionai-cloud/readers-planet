import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A settings section (design: admin settings.html .card): its title and a note on one bar, the content below. */
export function SettingsCard({
  title,
  note,
  action,
  children,
  className,
}: {
  title: string;
  note?: ReactNode;
  /** A link or button at the bar's end, after the note. */
  action?: ReactNode;
  children: ReactNode;
  /** For the body: padding, or none for a table that runs edge to edge. */
  className?: string;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-3.5">
        <h2 className="text-[15px] font-bold">{title}</h2>
        {(note || action) && (
          <div className="flex flex-wrap items-center gap-3 text-sm text-ink-2">
            {note}
            {action}
          </div>
        )}
      </div>
      <div className={cn('p-5', className)}>{children}</div>
    </section>
  );
}
