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
import { useId, useState, type ReactNode } from 'react';
import { Slip, SlipRow, SlipTitle } from '@/components/store/checkout/slip';
import { useBuybar } from '@/components/store/use-buybar';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Bench } from './bench';
import { ChoiceMark } from './choice-mark';
import styles from './print-calculator.module.css';
import { PrintRequestForm } from './print-request-form';

type Option = { value: string; label: string; note: string };

const LABEL = 'font-serif text-[21px] leading-tight font-[650] tracking-[-0.012em]';

/** A choice of a few, as large tappable cards with a small picture of each (design: m-print.html `.seg`). */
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
  columns?: 2 | 3 | 4;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className={cn(LABEL, 'pb-3')}>{label}</legend>
      <div
        className={cn(
          'grid gap-2.5',
          columns === 3 ? 'grid-cols-3' : columns === 4 ? 'grid-cols-2 xl:grid-cols-4' : 'grid-cols-2',
        )}
      >
        {options.map((o) => {
          const off = disabled?.(o.value) ?? false;
          return (
            <label
              key={o.value}
              className={cn(
                'relative flex min-h-14 cursor-pointer flex-col rounded-2xl border-[1.5px] border-line-strong bg-surface px-3.5 pt-3 pb-3 leading-snug max-sm:px-3',
                'has-checked:border-brand has-checked:bg-brand-soft has-checked:shadow-[inset_0_0_0_1px_var(--color-brand)]',
                !off && 'hover:border-brand',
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
              <ChoiceMark name={name} value={o.value} />
              <span className="mt-2 font-bold break-words">{o.label}</span>
              <span className="text-[14px] text-ink-3">{o.note}</span>
            </label>
          );
        })}
      </div>
      {hint && <p className="mt-2.5 text-[15px] text-ink-3">{hint}</p>}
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
    <div className="flex h-[54px] w-full items-center rounded-full border-[1.5px] border-input bg-surface has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus sm:w-[210px]">
      <button
        type="button"
        aria-label={label[0]}
        aria-disabled={value <= min}
        onClick={() => value > min && onChange(value - step)}
        className="inline-flex h-full w-12 items-center justify-center rounded-l-full hover:bg-soft aria-disabled:text-faint"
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
        className="h-full min-w-0 flex-1 bg-transparent text-center text-lg font-extrabold tabular-nums outline-none"
      />
      <button
        type="button"
        aria-label={label[1]}
        aria-disabled={value >= max}
        onClick={() => value < max && onChange(value + step)}
        className="inline-flex h-full w-12 items-center justify-center rounded-r-full hover:bg-soft aria-disabled:text-faint"
      >
        <PlusIcon aria-hidden className="size-4" />
      </button>
    </div>
  );
}

const PRESETS = [100, 200, 300, 500];
const labelOf = (list: readonly Option[], value: string) => list.find((o) => o.value === value)?.label ?? value;

/**
 * The price calculator: every choice reprices at once with the rates staff set, the same sum the server makes, and
 * redraws the book on the binder's bench beside it. Below it, the form that sends the job.
 */
export function PrintCalculator({
  rates,
  whatsapp,
  children,
}: {
  rates: PrintRates;
  whatsapp: string | null;
  /** The page's title and first words, above the choices. */
  children: ReactNode;
}) {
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
  // The title typed in the form below goes on the drawn book's cover.
  const [title, setTitle] = useState('');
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
    <div className={styles.shop}>
      <div className={styles.top}>{children}</div>
      {/* Desktop: the bench and the price stay beside the choices and the form. Phones: the bench stays at the top while
          the choices go by under it, and the rest slides over it. */}
      <div className={styles.side}>
        <Bench spec={spec} title={title} className={styles.bench} />
        <section aria-labelledby="your-book" className={styles.price}>
          <Slip main>
            <SlipTitle id="your-book">Your book</SlipTitle>
            <p className="mt-1.5 text-[15.5px] text-ink-3">{summary}</p>
            {/* One short line for screen readers as the price changes, not the whole list each time. */}
            <p role="status" className="sr-only">
              {price.ok ? `Total ${formatPKR(price.totalPaisa)}` : price.message}
            </p>
            {price.ok ? (
              <dl className="mt-3">
                <SlipRow label="Printing, per copy">{formatPKR(price.printingPaisa)}</SlipRow>
                <SlipRow label="Binding and cover">{formatPKR(price.bindingPaisa)}</SlipRow>
                {price.discountPaisa > 0 && (
                  <SlipRow label={<>Quantity discount ({price.discountPercent}%)</>} look="saving">
                    −{formatPKR(price.discountPaisa)}
                  </SlipRow>
                )}
                <SlipRow label="Total" look="total">
                  {formatPKR(price.totalPaisa)}
                </SlipRow>
              </dl>
            ) : (
              <p role="alert" className="mt-3 font-semibold text-bad">
                {price.message}.
              </p>
            )}
            <p className="mt-2 text-[15px] text-ink-3">
              Delivery is added when we confirm the price. We check your files first, and you pay before we print.
            </p>
            <a href="#send" className={cn(buttonVariants(), 'mt-4 w-full max-lg:hidden')}>
              Send your files
            </a>
          </Slip>
        </section>
      </div>

      <div id="price" className={styles.choices}>
        <div>
          <label htmlFor={ids.pages} className={cn(LABEL, 'block pb-3')}>
            Number of pages
          </label>
          <div className="flex flex-wrap items-center gap-2.5">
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
            {PRESETS.filter((n) => n >= min && n <= max).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={spec.pages === n}
                onClick={() => set('pages', n)}
                className="inline-flex min-h-11 items-center rounded-full border-[1.5px] border-line-strong/50 bg-soft px-4 text-[15px] font-semibold hover:border-line-strong aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-surface max-sm:flex-1 max-sm:justify-center max-sm:px-2"
              >
                {n}
                <span className="sr-only sm:not-sr-only sm:whitespace-pre"> pages</span>
              </button>
            ))}
          </div>
          <p id={ids.pagesHint} className="mt-2.5 text-[15px] text-ink-3">
            {min}–{max} pages for {spec.binding}. Odd numbers round up to the next even page.
          </p>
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
          columns={3}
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
        <div>
          <label htmlFor={ids.copies} className={cn(LABEL, 'block pb-3')}>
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
          {discounts && <p className="mt-2.5 text-[15px] text-ink-3">{discounts}.</p>}
        </div>
      </div>

      <div className={styles.send}>
        <PrintRequestForm spec={spec} priceOk={price.ok} whatsapp={whatsapp} summary={summary} onTitle={setTitle} />
      </div>

      {/* Phones: the price per copy, the total and the way to send files stay at the foot of the screen. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-surface px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] shadow-[0_-6px_16px_color-mix(in_srgb,var(--color-ink)_6%,transparent)] lg:hidden">
        <p className="min-w-0 flex-1">
          <span className="block text-sm text-ink-3">{perCopy != null ? `${formatPKR(perCopy)} per copy` : ' '}</span>
          <strong className="text-xl tabular-nums">{price.ok ? formatPKR(price.totalPaisa) : '—'}</strong>
        </p>
        <a href="#send" className={cn(buttonVariants(), 'min-w-[150px]')}>
          Upload files
        </a>
      </div>
    </div>
  );
}
