import type { ComponentProps, ReactNode } from 'react';

/** The frame of the sign-in and set-up pages: the store's mark, a title, and the form. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-10 sm:items-center">
      <div className="flex w-full max-w-[440px] flex-col gap-6 rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <p className="flex items-center gap-2 font-serif text-lg font-bold">
          <svg viewBox="0 0 36 36" className="size-7 shrink-0" aria-hidden>
            <circle cx="18" cy="18" r="11" className="fill-marigold" />
            <ellipse
              cx="18"
              cy="18"
              rx="17"
              ry="6"
              className="fill-none stroke-ink"
              strokeWidth="2.2"
              transform="rotate(-20 18 18)"
            />
          </svg>
          <span translate="no">Readers Planet</span>
          <span className="font-sans text-sm font-semibold text-ink-3">Admin</span>
        </p>
        <h1 className="font-serif text-2xl leading-tight font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}

/** A labelled text field, at the size the design system sets for inputs (16 px text, 48 px tall). */
export function Field({
  label,
  hint,
  id,
  ...input
}: { label: string; hint?: string; id: string } & ComponentProps<'input'>) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="h-12 rounded-[10px] border-[1.5px] border-input bg-surface px-3.5 text-base"
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-[13px] text-ink-3">
          {hint}
        </p>
      )}
    </div>
  );
}

/** A failed step, said next to the form and announced. */
export function FormError({ message }: { message: string | null }) {
  return (
    <p role="alert" className="text-sm font-semibold text-bad empty:hidden">
      {message}
    </p>
  );
}
