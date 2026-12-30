'use client';

import { formatPKR } from '@rp/shared';
import {
  BINDINGS,
  FINISHES,
  fitPages,
  INTERIORS,
  PAPERS,
  PRINT_SIZES,
  printPrice,
  type PrintRates,
  type PrintSpec,
} from '@rp/shared/print';
import { MinusIcon, PlusIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useBuybar } from '@/components/store/use-buybar';
import { cn } from '@/lib/utils';
import { PrintRequestForm } from './print-request-form';

type Option = { value: string; label: string; note: string };

/** A choice of a few, as large tappable cards (design: m-print.html `.seg`). */
function Segment<K extends keyof PrintSpec>({
  name,
  label,
  options,
  value,
  onChange,
  disabled,
  hint,
  columns = 2,
}: {
  name: K;
  label: string;
  options: readonly Option[];
  value: string;
  onChange: (v: string) => void;
  disabled?: (v: string) => boolean;
  hint?: string;
  columns?: 1 | 2 | 3 | 4;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-2 text-sm font-bold">{label}</legend>
      <div
        className={cn(
          'grid gap-2',
          columns === 1
            ? 'grid-cols-1'
            : columns === 3
              ? 'grid-cols-3'
              : columns === 4
                ? 'grid-cols-2 lg:grid-cols-4'
                : 'grid-cols-2',
        )}
      >
        {options.map((o) => {
          const off = disabled?.(o.value) ?? false;
          return (
            <label
              key={o.value}
              className={cn(
                'relative flex min-h-14 cursor-pointer flex-col justify-center rounded-[10px] border-[1.5px] border-input bg-surface px-3.5 py-2',
                'has-checked:border-2 has-checked:border-ink has-checked:bg-brand-soft has-checked:px-[13px]',
                'has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus',
                off && 'cursor-not-allowed opacity-45',
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={value === o.value}
                disabled={off}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              <span className="font-bold">{o.label}</span>
              <span className="text-[13px] text-ink-3">{o.note}</span>
            </label>
          );
        })}
      </div>
      {hint && <p className="text-[13px] text-ink-3">{hint}</p>}
    </fieldset>
  );
}

/**
 * A number with − and + either side. What is typed stays as typed until the field is left (or Enter), then fits the
 * limits: clamping on every keystroke would turn the "3" of "300" into the minimum.
 */
function Stepper({
  id,
  value,
  onChange,
  step,
  min,
  max,
  label,
  describedBy,
}: {
  id: string;
  value: number;
  onChange: (n: number) => void;
  step: number;
  min: number;
  max: number;
  label: [string, string];
  describedBy?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft == null) return;
    onChange(Number(draft) || min);
    setDraft(null);
  };
  return (
    <div className="flex h-[52px] w-full items-center rounded-[10px] border-[1.5px] border-input bg-surface sm:w-[200px]">
      <button
        type="button"
        aria-label={label[0]}
        aria-disabled={value <= min}
        onClick={() => value > min && onChange(value - step)}
        className="inline-flex h-full w-12 items-center justify-center rounded-l-[10px] hover:bg-soft aria-disabled:text-faint"
      >
        <MinusIcon aria-hidden className="size-4" />
      </button>
      <input
        id={id}
        inputMode="numeric"
        value={draft ?? value}
        aria-describedby={describedBy}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          commit();
        }}
        className="h-full min-w-0 flex-1 bg-transparent text-center text-lg font-extrabold tabular-nums"
      />
      <button
        type="button"
        aria-label={label[1]}
        aria-disabled={value >= max}
        onClick={() => value < max && onChange(value + step)}
        className="inline-flex h-full w-12 items-center justify-center rounded-r-[10px] hover:bg-soft aria-disabled:text-faint"
      >
        <PlusIcon aria-hidden className="size-4" />
      </button>
    </div>
  );
}

const PRESETS = [100, 200, 300, 500];
const labelOf = (list: readonly Option[], value: string) => list.find((o) => o.value === value)?.label ?? value;

/**
 * The price calculator (design: m-print.html, PrintCalculator.dc.html): every choice reprices at once with the rates
 * staff set, the same sum the server makes. Below it, the form that sends the job.
 */
export function PrintCalculator({ rates, whatsapp }: { rates: PrintRates; whatsapp: string | null }) {
  const ids = { pages: useId(), pagesHint: useId(), copies: useId() };
  const [spec, setSpec] = useState<PrintSpec>({
    pages: fitPages(rates, 'paperback', 200),
    size: 'A5',
    binding: 'paperback',
    interior: 'bw',
    paper: '80w',
    finish: 'matte',
    copies: 1,
  });
  useBuybar(true);
  const set = <K extends keyof PrintSpec>(key: K, value: PrintSpec[K]) =>
    setSpec((s) => {
      const next = { ...s, [key]: value };
      if (key === 'binding' || key === 'pages') next.pages = fitPages(rates, next.binding, next.pages);
      // A paper the new inside doesn't come on falls back to the standard one.
      if (rates.perPage[next.interior][next.paper] == null) {
        next.paper = PAPERS.find((p) => rates.perPage[next.interior][p.value] != null)?.value ?? next.paper;
      }
      return next;
    });
  const [min, max] = rates.limits[spec.binding];
  const price = printPrice(rates, spec);
  const perCopy = price.ok ? Math.round(price.totalPaisa / spec.copies / 100) * 100 : null;
  const summary = [
    `${spec.pages} pages`,
    labelOf(PRINT_SIZES, spec.size),
    labelOf(BINDINGS, spec.binding).toLowerCase(),
    labelOf(INTERIORS, spec.interior).toLowerCase(),
    labelOf(PAPERS, spec.paper),
    labelOf(FINISHES, spec.finish).toLowerCase(),
    spec.copies === 1 ? '1 copy' : `${spec.copies} copies`,
  ].join(' · ');
  const discounts = rates.discounts.map((d) => `${d.from}+ copies save ${d.percent}%`).join(', ');

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.pages} className="text-sm font-bold">
            Number of pages
          </label>
          <Stepper
            id={ids.pages}
            value={spec.pages}
            step={2}
            min={min}
            max={max}
            label={['2 fewer pages', '2 more pages']}
            describedBy={ids.pagesHint}
            onChange={(n) => set('pages', n)}
          />
          <p id={ids.pagesHint} className="text-[13px] text-ink-3">
            {min}–{max} pages for {spec.binding}. Odd numbers round up to the next even page.
          </p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.filter((n) => n >= min && n <= max).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={spec.pages === n}
                onClick={() => set('pages', n)}
                className="inline-flex min-h-10 items-center rounded-full border border-input bg-surface px-3.5 text-sm font-semibold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface"
              >
                {n} pages
              </button>
            ))}
          </div>
        </div>
        <Segment
          name="size"
          label="Book size"
          options={PRINT_SIZES}
          value={spec.size}
          onChange={(v) => set('size', v as PrintSpec['size'])}
          columns={4}
        />
        <Segment
          name="binding"
          label="Binding"
          options={BINDINGS.map((b) => ({
            ...b,
            note: `${rates.limits[b.value][0]}–${rates.limits[b.value][1]} pages`,
          }))}
          value={spec.binding}
          onChange={(v) => set('binding', v as PrintSpec['binding'])}
          columns={3}
        />
        <Segment
          name="interior"
          label="Inside pages"
          options={INTERIORS}
          value={spec.interior}
          onChange={(v) => set('interior', v as PrintSpec['interior'])}
          columns={1}
        />
        <Segment
          name="paper"
          label="Paper"
          options={PAPERS}
          value={spec.paper}
          onChange={(v) => set('paper', v as PrintSpec['paper'])}
          disabled={(v) => rates.perPage[spec.interior][v as PrintSpec['paper']] == null}
          hint={
            PAPERS.some((p) => rates.perPage[spec.interior][p.value] == null)
              ? 'Some papers come with black-and-white pages only.'
              : undefined
          }
          columns={3}
        />
        <Segment
          name="finish"
          label="Cover finish"
          options={FINISHES}
          value={spec.finish}
          onChange={(v) => set('finish', v as PrintSpec['finish'])}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor={ids.copies} className="text-sm font-bold">
            Copies
          </label>
          <Stepper
            id={ids.copies}
            value={spec.copies}
            step={1}
            min={1}
            max={1000}
            label={['One fewer copy', 'One more copy']}
            onChange={(n) => set('copies', Math.min(1000, Math.max(1, n)))}
          />
          {discounts && <p className="text-[13px] text-ink-3">{discounts}.</p>}
        </div>
      </div>

      <section
        aria-labelledby="your-book"
        className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4 lg:sticky lg:top-[96px] lg:p-5"
      >
        <h2 id="your-book" className="font-sans text-base font-bold">
          Your book
        </h2>
        <p className="text-[15px]">{summary}</p>
        {/* One short line for screen readers as the price changes, not the whole list each time. */}
        <p role="status" className="sr-only">
          {price.ok ? `Total ${formatPKR(price.totalPaisa)}` : price.message}
        </p>
        {price.ok ? (
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[15px]">
            <dt className="text-ink-3">Printing, per copy</dt>
            <dd className="text-right font-semibold tabular-nums">{formatPKR(price.printingPaisa)}</dd>
            <dt className="text-ink-3">Binding and cover</dt>
            <dd className="text-right font-semibold tabular-nums">{formatPKR(price.bindingPaisa)}</dd>
            {price.discountPaisa > 0 && (
              <>
                <dt className="text-ink-3">Quantity discount ({price.discountPercent}%)</dt>
                <dd className="text-right font-semibold text-ok tabular-nums">−{formatPKR(price.discountPaisa)}</dd>
              </>
            )}
            <dt className="text-lg font-extrabold">Total</dt>
            <dd className="text-right text-lg font-extrabold tabular-nums">{formatPKR(price.totalPaisa)}</dd>
          </dl>
        ) : (
          <p role="alert" className="font-semibold text-bad">
            {price.message}.
          </p>
        )}
        <p className="rounded-[10px] bg-soft px-3 py-2 text-[13px] text-ink-2">
          Delivery is added when we confirm the price. We check your files first, and you pay before we print.
        </p>
        <a
          href="#send"
          className="hidden h-12 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground hover:bg-primary-hover lg:inline-flex"
        >
          Send your files
        </a>
      </section>

      <div className="lg:col-span-2">
        <PrintRequestForm spec={spec} priceOk={price.ok} whatsapp={whatsapp} summary={summary} />
      </div>

      {/* Phones: the price per copy, the total and the way to send files stay at the foot of the screen. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-surface px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] shadow-[0_-6px_16px_color-mix(in_srgb,var(--color-ink)_6%,transparent)] lg:hidden">
        <p className="min-w-0 flex-1">
          <span className="block text-[13px] text-ink-3">
            {perCopy != null ? `${formatPKR(perCopy)} per copy` : ' '}
          </span>
          <strong className="text-xl tabular-nums">{price.ok ? formatPKR(price.totalPaisa) : '—'}</strong>
        </p>
        <a
          href="#send"
          className="inline-flex h-12 min-w-[150px] items-center justify-center rounded-full bg-primary px-4 font-bold text-primary-foreground"
        >
          Upload files
        </a>
      </div>
    </div>
  );
}
