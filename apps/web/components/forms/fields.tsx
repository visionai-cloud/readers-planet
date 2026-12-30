import { cn } from 'cn';
import type { ComponentProps, ReactNode } from 'react';

// The form controls of the store and the admin: native elements (selects and dates open the phone's own pickers), with
// the label, hint and error wired to the control for screen readers. Their size and corners differ between the two
// (--field-*, globals.css).

export const inputClass =
  'h-(--field-height) w-full min-w-0 rounded-(--field-radius) border-[1.5px] border-input bg-surface px-3.5 text-base aria-invalid:border-bad';

const describedBy = (id: string, hint?: ReactNode, error?: string) =>
  [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;

/** A label above its control, with an optional hint and the field's error under it. */
export function FieldShell({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-(length:--field-label) leading-(--field-label-line) font-bold">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-[13px] text-ink-3">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-semibold text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

type Common = { id: string; label: ReactNode; hint?: ReactNode; error?: string; className?: string };

export function TextField({ id, label, hint, error, className, ...input }: Common & ComponentProps<'input'>) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <input
        id={id}
        name={id}
        // Catalog fields: no browser autofill of people's names or addresses.
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={inputClass}
        {...input}
      />
    </FieldShell>
  );
}

export function TextArea({ id, label, hint, error, className, ...input }: Common & ComponentProps<'textarea'>) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <textarea
        id={id}
        name={id}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={cn(inputClass, 'h-auto min-h-32 py-3 leading-normal')}
        {...input}
      />
    </FieldShell>
  );
}

export function SelectField({
  id,
  label,
  hint,
  error,
  className,
  options,
  ...select
}: Common & ComponentProps<'select'> & { options: { value: string; label: string }[] }) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <select
        id={id}
        name={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={cn(inputClass, 'field-select')}
        {...select}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

/** A tick box with its label beside it, the whole row clickable (44 px tall). */
export function CheckboxField({
  id,
  label,
  hint,
  ...input
}: { id: string; label: ReactNode; hint?: ReactNode } & Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <div className="flex flex-col gap-0.5">
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-semibold">
        <input
          id={id}
          name={id}
          type="checkbox"
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="size-5 shrink-0 accent-(--field-tick)"
          {...input}
        />
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="pl-8 text-[13px] text-ink-3">
          {hint}
        </p>
      )}
    </div>
  );
}

/** A form section: a heading, an optional line about it, and its fields. */
export function FormSection({
  title,
  description,
  children,
  className,
  step,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Its number in a form done in steps (checkout): shown in a circle before the title. */
  step?: number;
}) {
  return (
    <section className={cn('flex flex-col gap-5 rounded-xl border border-line bg-surface p-5 sm:p-6', className)}>
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2.5 font-serif text-xl font-bold">
          {step != null && (
            <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-ink font-sans text-sm font-extrabold text-surface">
              {step}
              <span className="sr-only">.</span>
            </span>
          )}
          {title}
        </h2>
        {description && <p className="text-sm text-ink-3">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** The outcome of a save, beside the button: an error is announced as an alert, a success politely. */
export function SaveStatus({ error, saved }: { error: string | null; saved: string | null }) {
  return (
    <>
      <p role="alert" className="text-sm font-semibold text-bad empty:hidden">
        {error}
      </p>
      <p role="status" className="text-sm font-semibold text-ok empty:hidden">
        {error ? null : saved}
      </p>
    </>
  );
}
