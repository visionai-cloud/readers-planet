'use client';

import { supplierInputSchema, supplierPatchSchema, type AdminSupplier } from '@rp/shared/catalog-admin';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { useFocusFirstError, useUnsavedWarning } from '@/components/forms/form-guard';
import { FormSection, SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { Button, buttonVariants } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { booksHref } from '@/lib/admin-books';
import { SUPPLIERS_PATH } from '@/lib/admin-taxonomy';
import { useHydrated } from '@/lib/use-hydrated';

type Form = {
  name: string;
  contactName: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  notes: string;
};

const toForm = (s?: AdminSupplier): Form => ({
  name: s?.name ?? '',
  contactName: s?.contactName ?? '',
  phone: s?.phone ?? '',
  email: s?.email ?? '',
  city: s?.city ?? '',
  address: s?.address ?? '',
  notes: s?.notes ?? '',
});

/**
 * A supplier's name and how to reach them (staff only: never on the store). New, or saved whole; deleted only when no
 * edition names them.
 */
export function SupplierEditor({ supplier }: { supplier?: AdminSupplier }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [form, setForm] = useState<Form>(() => toForm(supplier));
  // What was last saved (or nothing, for a new supplier): leaving with other changes asks first.
  const [kept, setKept] = useState<Form>(() => toForm(supplier));
  const [leaving, setLeaving] = useState(false);
  useUnsavedWarning(!leaving && JSON.stringify(form) !== JSON.stringify(kept));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const field = (key: keyof Form) => ({
    id: `supplier-${key}`,
    value: form[key],
    onChange: (e: { target: { value: string } }) => {
      setForm((f) => ({ ...f, [key]: e.target.value }));
      setSaved(null);
    },
    error: errors[key],
  });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    const parsed = (supplier ? supplierPatchSchema : supplierInputSchema).safeParse(form);
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        found[String(issue.path[0])] ??= issue.path[0] === 'name' ? 'Enter the supplier’s name' : issue.message;
      }
      setErrors(found);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setPending(true);
    const res = supplier
      ? await adminApi<AdminSupplier>('PATCH', `catalog/suppliers/${supplier.id}`, parsed.data)
      : await adminApi<AdminSupplier>('POST', 'catalog/suppliers', parsed.data);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    setErrors({});
    if (!supplier) {
      setLeaving(true);
      router.push(`${SUPPLIERS_PATH}/${res.data.id}`);
      return;
    }
    setForm(toForm(res.data));
    setKept(toForm(res.data));
    setSaved('Saved.');
    router.refresh();
  };

  const remove = async () => {
    if (!supplier || !window.confirm(`Delete ${supplier.name}? This can’t be undone.`)) return;
    setPending(true);
    const res = await adminApi('DELETE', `catalog/suppliers/${supplier.id}`);
    setPending(false);
    if (!res.ok) return setError(res.message);
    setLeaving(true);
    router.push(SUPPLIERS_PATH);
    router.refresh();
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <FormSection title="Details" description="Only staff see suppliers. Shoppers never do.">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField {...field('name')} label="Name" required maxLength={200} autoComplete="off" />
          <TextField {...field('contactName')} label="Contact person (optional)" maxLength={200} autoComplete="off" />
          <TextField
            {...field('phone')}
            label="Phone (optional)"
            hint="Any number, like 042 3576 1234 or 0300 1234567."
            type="tel"
            inputMode="tel"
            maxLength={40}
            autoComplete="off"
          />
          <TextField
            {...field('email')}
            label="Email (optional)"
            type="email"
            inputMode="email"
            spellCheck={false}
            autoCapitalize="none"
            maxLength={200}
            autoComplete="off"
          />
          <TextField {...field('city')} label="City (optional)" maxLength={100} autoComplete="off" />
          <TextArea {...field('address')} label="Address (optional)" maxLength={500} />
          <TextArea
            {...field('notes')}
            label="Notes (optional)"
            hint="Terms, delivery days, who to ask for: anything staff should know."
            maxLength={2000}
            className="md:col-span-2"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || !hydrated}>
            {pending ? 'Saving…' : supplier ? 'Save' : 'Add supplier'}
          </Button>
          {supplier ? (
            <Button type="button" variant="link" disabled={pending} onClick={remove}>
              Delete {supplier.name}
            </Button>
          ) : (
            <Link href={SUPPLIERS_PATH} className={buttonVariants({ variant: 'link' })}>
              Cancel
            </Link>
          )}
          <SaveStatus error={error} saved={saved} />
        </div>
      </FormSection>
      {supplier && supplier.editionCount > 0 && (
        <p className="text-ink-2">
          {supplier.editionCount === 1 ? '1 edition comes' : `${supplier.editionCount} editions come`} from them.{' '}
          <Link
            href={booksHref({ supplier: supplier.id })}
            className="font-semibold underline underline-offset-4 hover:no-underline"
          >
            See those books
          </Link>
        </p>
      )}
    </form>
  );
}
