'use client';

import type { PrintRates } from '@rp/shared/print';
import { BINDINGS, FINISHES, INTERIORS, PAPERS, PRINT_SIZES } from '@rp/shared/print';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { useFocusFirstError, useUnsavedWarning } from '@/components/forms/form-guard';
import { CheckboxField, FormSection, SaveStatus, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { DISCOUNT_ROWS, ratesFromForm, ratesToForm } from '@/lib/admin-print';
import { useHydrated } from '@/lib/use-hydrated';

/** The print rates and whether print on demand is open. The store's calculator uses exactly these. */
export function RatesEditor({ isOpen, rates }: { isOpen: boolean; rates: PrintRates | null }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [form, setForm] = useState(() => ratesToForm(rates));
  const [open, setOpen] = useState(isOpen);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  // What was last saved, updated on save: leaving right after saving isn't mistaken for unsaved changes.
  const [savedState, setSavedState] = useState(() => ({ form: ratesToForm(rates), open: isOpen }));
  useUnsavedWarning((JSON.stringify(form) !== JSON.stringify(savedState.form) || open !== savedState.open) && !pending);
  const cell = (key: string, label: string, hint?: string) => (
    <TextField
      id={key}
      label={label}
      hint={hint}
      inputMode="decimal"
      value={form[key] ?? ''}
      error={errors[key]}
      onChange={(e) => {
        setForm((f) => ({ ...f, [key]: e.target.value }));
        setSaved(null);
      }}
      maxLength={10}
    />
  );

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const read = ratesFromForm(form);
    if (!read.ok) {
      setErrors(read.errors);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setErrors({});
    setError(null);
    setPending(true);
    const res = await adminApi('PUT', 'print/settings', { isOpen: open, rates: read.rates });
    setPending(false);
    if (!res.ok) return setError(res.message);
    setSavedState({ form, open });
    setSaved(open ? 'Saved. Customers see these prices within a minute.' : 'Saved. Print on demand stays closed.');
    router.refresh();
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex max-w-4xl flex-col gap-6">
      <FormSection
        title="Price per page (Rs)"
        description="Leave a paper blank where it isn’t offered with those pages."
      >
        {INTERIORS.map((i) => (
          <fieldset key={i.value} className="grid gap-4 sm:grid-cols-3">
            <legend className="pb-2 text-sm font-bold">{i.label}</legend>
            {PAPERS.map((p) => (
              <div key={p.value}>{cell(`page.${i.value}.${p.value}`, `${i.label}, ${p.label}`)}</div>
            ))}
          </fieldset>
        ))}
      </FormSection>
      <FormSection title="Size multiplier" description="On the price per page: 1 for A5, 1.7 makes A4 70% dearer.">
        <div className="grid gap-4 sm:grid-cols-4">
          {PRINT_SIZES.map((s) => (
            <div key={s.value}>{cell(`size.${s.value}`, s.label)}</div>
          ))}
        </div>
      </FormSection>
      <FormSection title="Binding, per copy (Rs)" description="With the fewest and most pages each binding holds.">
        {BINDINGS.map((b) => (
          <div key={b.value} className="grid gap-4 sm:grid-cols-3">
            {cell(`binding.${b.value}`, `${b.label} (Rs)`)}
            {cell(`min.${b.value}`, `${b.label}: fewest pages`)}
            {cell(`max.${b.value}`, `${b.label}: most pages`)}
          </div>
        ))}
        <div className="grid gap-4 sm:grid-cols-3">
          {FINISHES.map((f) => (
            <div key={f.value}>{cell(`finish.${f.value}`, `${f.label} cover (Rs)`)}</div>
          ))}
        </div>
      </FormSection>
      <FormSection
        title="Quantity discounts"
        description="From that many copies, that percent off. Leave rows blank for fewer."
      >
        {Array.from({ length: DISCOUNT_ROWS }, (_, n) => (
          <div key={n} className="grid gap-4 sm:grid-cols-2">
            {cell(`from.${n}`, `Discount ${n + 1}: from copies`)}
            {cell(`percent.${n}`, `Discount ${n + 1}: percent off`)}
          </div>
        ))}
      </FormSection>
      <FormSection title="Open to customers">
        <CheckboxField
          id="isOpen"
          label="Show print on demand in the store"
          hint="Its page, the homepage band and the menu and footer links appear while this is ticked."
          checked={open}
          onChange={(e) => {
            setOpen(e.target.checked);
            setSaved(null);
          }}
        />
      </FormSection>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || !hydrated}>
          {pending ? 'Saving…' : 'Save rates'}
        </Button>
        <SaveStatus error={error} saved={saved} />
      </div>
    </form>
  );
}
