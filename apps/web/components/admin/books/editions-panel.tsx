'use client';

import { BOOK_FORMATS, SUPPLIES, type Supply } from '@rp/shared/catalog';
import type { AdminEdition, AdminWork } from '@rp/shared/catalog-admin';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  editionFieldErrors,
  editionFromForm,
  editionToForm,
  languageOptions,
  type EditionForm,
} from '@/lib/admin-books';
import { adminSend } from '@/lib/admin-client';
import { editionLabel, formatLabel } from '@/lib/edition';
import { CheckboxField, FormSection, SaveStatus, SelectField, TextField } from '@/components/forms/fields';
import { CoverField } from './cover-field';
import { LookInsideField } from './look-inside-field';
import { EditionPrice } from './edition-price';
import { EditionStatus } from './edition-status';
import { DISCARD_QUESTION, useFocusFirstError, useUnsavedWarning } from '@/components/forms/form-guard';
import { LookupPicker } from './lookup-picker';
import { useHydrated } from '@/lib/use-hydrated';

const SUPPLY_LABELS: Record<Supply, string> = {
  STOCKED: 'Kept in stock',
  ON_ORDER: 'Ordered in for each customer',
  PREORDER: 'Pre-order (not published yet)',
  OUT_OF_PRINT: 'Out of print',
};

type Editing = { edition?: AdminEdition } | null;

/**
 * A book's editions: each with its price, stock and state, and a side panel to add or edit one. `openEdition` (from
 * the books list's Edit edition link) opens that edition's panel at once.
 */
export function EditionsPanel({ work, openEdition }: { work: AdminWork; openEdition?: string }) {
  const [editing, setEditing] = useState<Editing>(() => {
    const edition = work.editions.find((e) => e.id === openEdition);
    return edition ? { edition } : null;
  });
  const dirty = useRef(false);
  const open = (edition?: AdminEdition) => {
    dirty.current = false;
    setEditing({ edition });
  };
  // Esc, the backdrop and the close button ask first when the panel has unsaved changes.
  const shut = () => {
    setEditing(null);
    // Reloading the editor after closing shouldn't open the panel again.
    if (openEdition) window.history.replaceState(null, '', window.location.pathname);
  };
  const close = () => {
    if (dirty.current && !window.confirm(DISCARD_QUESTION)) return;
    shut();
  };
  const onDirtyChange = useCallback((d: boolean) => {
    dirty.current = d;
  }, []);

  return (
    <FormSection
      title="Editions"
      description="Each language, format or publisher you stock and sell. The default edition opens first on the book’s page."
    >
      {work.editions.length === 0 ? (
        <p className="text-ink-2">No editions yet. Add one to give the book a price and stock.</p>
      ) : (
        <div className="-mx-5 overflow-x-auto sm:-mx-6">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="border-b border-line text-ink-3">
              <tr>
                <th className="py-2 pr-3 pl-5 font-semibold sm:pl-6">Edition</th>
                <th className="hidden px-3 py-2 font-semibold lg:table-cell">Publisher</th>
                <th className="hidden px-3 py-2 font-semibold xl:table-cell">Supplier</th>
                <th className="hidden px-3 py-2 font-semibold md:table-cell">ISBN</th>
                <th className="px-3 py-2 text-right font-semibold">Price</th>
                <th className="px-3 py-2 text-right font-semibold">Stock</th>
                <th className="px-3 py-2 font-semibold">State</th>
                <th className="py-2 pr-5 pl-3 sm:pr-6">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {work.editions.map((e) => (
                <tr key={e.id} className="border-b border-line last:border-b-0">
                  <td className="py-3 pr-3 pl-5 sm:pl-6">
                    <span className="font-semibold">{editionLabel(e.format, e.languageCode) || 'Edition'}</span>
                    {e.isDefault && (
                      <span className="ml-2 rounded-md bg-marigold-soft px-1.5 py-0.5 text-xs font-bold text-marigold-ink">
                        Default
                      </span>
                    )}
                    {e.titleAsPrinted !== work.title && <span className="block text-ink-3">{e.titleAsPrinted}</span>}
                  </td>
                  <td className="hidden px-3 py-3 lg:table-cell">{e.publisher?.name ?? '—'}</td>
                  <td className="hidden px-3 py-3 xl:table-cell">{e.supplier?.name ?? 'Not set'}</td>
                  <td className="hidden px-3 py-3 tabular-nums md:table-cell">{e.isbn13 ?? '—'}</td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    <EditionPrice edition={e} />
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{e.stockQty}</td>
                  <td className="px-3 py-3">
                    <EditionStatus edition={e} />
                  </td>
                  <td className="py-2 pr-5 pl-3 text-right sm:pr-6">
                    <Button type="button" variant="outline" size="sm" onClick={() => open(e)}>
                      Edit<span className="sr-only"> {editionLabel(e.format, e.languageCode)} edition</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div>
        <Button type="button" variant="dark" onClick={() => open()}>
          Add an edition
        </Button>
      </div>
      <Sheet open={editing !== null} onOpenChange={(o) => !o && close()}>
        <SheetContent className="data-[side=right]:w-[min(100vw,600px)]">
          {editing && (
            <EditionFormView
              // A fresh form for each edition opened.
              key={editing.edition?.id ?? 'new'}
              work={work}
              edition={editing.edition}
              onDone={shut}
              onDirtyChange={onDirtyChange}
            />
          )}
        </SheetContent>
      </Sheet>
    </FormSection>
  );
}

function EditionFormView({
  work,
  edition,
  onDone,
  onDirtyChange,
}: {
  work: AdminWork;
  edition?: AdminEdition;
  onDone: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [initial] = useState<EditionForm>(() => editionToForm(edition, work));
  const [form, setForm] = useState<EditionForm>(initial);
  const [done, setDone] = useState(false);
  const dirty = !done && JSON.stringify(form) !== JSON.stringify(initial);
  useUnsavedWarning(dirty);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const set = <K extends keyof EditionForm>(key: K, value: EditionForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const field = (
    key: Exclude<keyof EditionForm, 'publisher' | 'supplier' | 'isActive' | 'makeDefault' | 'format' | 'supply'>,
  ) => ({
    id: `edition-${key}`,
    value: form[key],
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
    error: errors[key],
  });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    const result = editionFromForm(form, !edition);
    if (!result.ok) {
      setErrors(result.errors);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setErrors({});
    setPending(true);
    const res = edition
      ? await adminSend('PATCH', `editions/${edition.id}`, result.data)
      : await adminSend('POST', `works/${work.id}/editions`, result.data);
    setPending(false);
    if (!res.ok) {
      setErrors(editionFieldErrors(res.errors));
      setError(res.message);
      focusFirstError();
      return;
    }
    setDone(true);
    onDone();
    router.refresh();
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetHeader className="border-b border-line pr-14">
        <SheetTitle className="font-serif text-xl font-bold">
          {edition ? `Edit ${editionLabel(edition.format, edition.languageCode) || 'edition'}` : 'Add an edition'}
        </SheetTitle>
        <SheetDescription>{work.title}</SheetDescription>
      </SheetHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-4">
        {edition ? (
          <CoverField work={work} edition={edition} />
        ) : (
          <p className="text-sm text-ink-3">Add the edition first, then upload its cover and sample pages.</p>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Title as printed" required maxLength={300} {...field('titleAsPrinted')} />
          <TextField
            label="Urdu title as printed"
            lang="ur"
            dir="rtl"
            maxLength={300}
            className="[&_input]:font-urdu"
            {...field('titleAsPrintedUr')}
          />
          <SelectField
            label="Language"
            options={languageOptions(form.languageCode).map((l) => ({ value: l.code, label: l.name }))}
            {...field('languageCode')}
          />
          <SelectField
            id="edition-format"
            label="Format"
            value={form.format}
            onChange={(e) => set('format', e.target.value as EditionForm['format'])}
            error={errors.format}
            options={BOOK_FORMATS.map((f) => ({ value: f, label: formatLabel(f) }))}
          />
        </div>

        <div className="flex flex-col gap-2">
          {form.publisher ? (
            <div className="flex flex-col gap-1.5">
              <p className="text-sm font-bold">Publisher</p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{form.publisher.name}</span>
                <Button type="button" variant="link" size="sm" onClick={() => set('publisher', null)}>
                  Change<span className="sr-only"> publisher</span>
                </Button>
              </div>
            </div>
          ) : (
            <LookupPicker kind="publishers" label="Publisher" onPick={(p) => set('publisher', p)} />
          )}
          {errors.publisher && <p className="text-sm font-semibold text-bad">{errors.publisher}</p>}
        </div>

        <SupplierField
          supplier={form.supplier}
          publisher={form.publisher}
          required={!edition}
          error={errors.supplier}
          onChange={(s) => set('supplier', s)}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="ISBN"
            hint="ISBN-10 or -13; hyphens are fine. Leave blank if it has none."
            inputMode="numeric"
            autoComplete="off"
            {...field('isbn13')}
          />
          <TextField
            label="Edition"
            hint="Optional, like “2nd edition”."
            maxLength={200}
            {...field('editionStatement')}
          />
        </div>

        <fieldset className="grid gap-5 sm:grid-cols-3">
          <legend className="mb-3 font-serif text-lg font-bold">Price and stock</legend>
          <TextField label="Price (Rs)" inputMode="decimal" required {...field('price')} />
          <TextField label="Sale price (Rs)" hint="Blank for no sale." inputMode="decimal" {...field('salePrice')} />
          <TextField label="Copies in stock" inputMode="numeric" {...field('stockQty')} />
          <SelectField
            id="edition-supply"
            label="When it runs out"
            className="sm:col-span-2"
            value={form.supply}
            onChange={(e) => set('supply', e.target.value as Supply)}
            error={errors.supply}
            options={SUPPLIES.map((s) => ({ value: s, label: SUPPLY_LABELS[s] }))}
          />
          {form.supply === 'ON_ORDER' && (
            <TextField label="Usual wait (days)" hint="Shown to shoppers." inputMode="numeric" {...field('etaDays')} />
          )}
          {form.supply === 'PREORDER' && (
            <TextField label="Release date" hint="Shown to shoppers." type="date" {...field('releaseDate')} />
          )}
        </fieldset>

        <fieldset className="grid gap-5 sm:grid-cols-3">
          <legend className="mb-3 font-serif text-lg font-bold">Details</legend>
          <TextField label="Published" type="date" {...field('publishedOn')} />
          <TextField label="Pages" inputMode="numeric" {...field('pages')} />
          <TextField
            label="Weight (g)"
            hint="Needed to price delivery."
            inputMode="numeric"
            {...field('weightGrams')}
          />
          <TextField label="Width (mm)" inputMode="numeric" {...field('widthMm')} />
          <TextField label="Height (mm)" inputMode="numeric" {...field('heightMm')} />
        </fieldset>

        <div className="flex flex-col gap-1">
          <CheckboxField
            id="edition-isActive"
            label="Show on the store"
            checked={form.isActive}
            onChange={(e) => set('isActive', e.target.checked)}
          />
          {edition?.isDefault ? (
            <p className="text-sm text-ink-3">
              This is the default edition. To change that, make another edition the default.
            </p>
          ) : (
            <CheckboxField
              id="edition-makeDefault"
              label="Make this the default edition"
              hint="It opens first on the book’s page."
              checked={form.makeDefault}
              onChange={(e) => set('makeDefault', e.target.checked)}
            />
          )}
        </div>
        {edition && <LookInsideField edition={edition} />}
      </div>

      <div className="flex flex-wrap items-center gap-4 border-t border-line p-4">
        <Button type="submit" disabled={pending || !hydrated}>
          {pending ? 'Saving…' : edition ? 'Save edition' : 'Add edition'}
        </Button>
        <SaveStatus error={error} saved={null} />
      </div>
    </form>
  );
}

/**
 * Where the shop buys the edition (staff only: never on the store). Found as staff type, or added by name; when the
 * publisher is also the supplier, one tap makes that publisher the supplier (Suppliers keeps one record for them).
 */
function SupplierField({
  supplier,
  publisher,
  required,
  error,
  onChange,
}: {
  supplier: { id: string; name: string } | null;
  publisher: { id: string; name: string } | null;
  required: boolean;
  error?: string;
  onChange: (supplier: { id: string; name: string } | null) => void;
}) {
  const [linking, setLinking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const fromPublisher = async (p: { id: string; name: string }) => {
    setLinking(true);
    setProblem(null);
    const res = await adminSend<{ id: string; name: string }>('POST', 'suppliers/from-publisher', {
      publisherId: p.id,
    });
    setLinking(false);
    if (res.ok) onChange(res.data);
    else setProblem(res.message);
  };

  if (supplier) {
    return (
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-bold">Supplier</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{supplier.name}</span>
          <Button type="button" variant="link" size="sm" onClick={() => onChange(null)}>
            Change<span className="sr-only"> supplier</span>
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <LookupPicker
        kind="suppliers"
        label={required ? 'Supplier' : 'Supplier (not set yet)'}
        hint="Where you buy it. Only staff see this."
        error={error}
        onPick={onChange}
      />
      {publisher && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={linking}
            onClick={() => void fromPublisher(publisher)}
          >
            {linking ? 'Setting…' : `Buy from ${publisher.name}`}
          </Button>
          <span className="text-[13px] text-ink-3">The publisher is the supplier.</span>
        </div>
      )}
      {problem && <p className="text-sm font-semibold text-bad">{problem}</p>}
    </div>
  );
}
