import type { ReactNode } from 'react';
import { CheckIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** One of checkout's steps: its number in a circle, which becomes a tick once the step is filled in. */
export function CheckoutStep({
  step,
  title,
  done,
  children,
}: {
  step: number;
  title: string;
  done: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`step-${step}`}
      className="mt-[26px] flex flex-col gap-5 border-t border-line pt-6 lg:mt-[34px] lg:pt-[30px]"
    >
      <h2
        id={`step-${step}`}
        className="flex items-center gap-3.5 font-serif text-[23px] leading-[1.15] font-[650] lg:text-[27px]"
      >
        <span
          aria-hidden
          data-done={done || undefined}
          className={cn(
            'grid size-[34px] shrink-0 place-items-center rounded-full text-[17px] transition-colors duration-200 motion-reduce:transition-none lg:size-[38px] lg:text-[19px]',
            done ? 'bg-brand text-surface' : 'bg-rose text-brand-ink',
          )}
        >
          {done ? <CheckIcon className="size-[22px]" strokeWidth={3} /> : step}
        </span>
        <span>
          {title}
          {done && <span className="sr-only"> (filled in)</span>}
        </span>
      </h2>
      {children}
    </section>
  );
}

/** A quiet panel in the form: what delivery costs, or that there is nothing to pay. */
export const Note = ({ children, live }: { children: ReactNode; live?: boolean }) => (
  <p aria-live={live ? 'polite' : undefined} className="rounded-2xl bg-soft px-5 py-[15px] text-ink-3">
    {children}
  </p>
);

export type PayMethod = 'COD' | 'BANK_TRANSFER';

/** One way to pay, as a large tappable choice. */
export function PaymentOption({
  value,
  checked,
  disabled,
  onChange,
  title,
  detail,
}: {
  value: PayMethod;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: PayMethod) => void;
  title: string;
  detail: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3.5 rounded-2xl border-[1.5px] border-line-strong px-5 py-[17px] has-checked:border-brand has-checked:bg-brand/4 has-checked:shadow-[inset_0_0_0_1px_var(--color-brand)] has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <input
        type="radio"
        name="paymentMethod"
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
        className="mt-0.5 size-[22px] shrink-0 cursor-[inherit] appearance-none rounded-full border-[1.6px] border-input bg-surface checked:border-[7px] checked:border-brand"
      />
      <span className="flex min-w-0 flex-col">
        <span className="text-[17.5px] font-bold">{title}</span>
        <span className="text-ink-3">{detail}</span>
      </span>
    </label>
  );
}
