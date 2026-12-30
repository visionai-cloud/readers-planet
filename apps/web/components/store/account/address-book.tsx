'use client';

import { formatPakistaniMobile } from '@rp/shared';
import { ADDRESS_LABELS, addressInputSchema, MAX_ADDRESSES, type AccountAddress } from '@rp/shared/account';
import { useRef, useState, type FormEvent } from 'react';
import { CheckboxField, SaveStatus, SelectField, TextArea, TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { Button } from '@/components/ui/button';
import { accountSend } from '@/lib/account-client';
import { cn } from '@/lib/utils';
import { showToast } from '../toast';
import { useHydrated } from '@/lib/use-hydrated';
import { AccountSection } from './account-section';
import styles from './address-book.module.css';

const OTHER = 'other';
type Form = {
  label: string;
  recipientName: string;
  phone: string;
  cityChoice: string;
  otherCity: string;
  area: string;
  line1: string;
  landmark: string;
  isDefault: boolean;
};

const formOf = (a: AccountAddress | null, cities: string[], defaults: { name: string; phone: string }): Form => {
  const known = a && cities.find((c) => c.toLowerCase() === a.city.toLowerCase());
  return {
    label: a?.label ?? '',
    recipientName: a?.recipientName ?? defaults.name,
    phone: a ? formatPakistaniMobile(a.phone) : defaults.phone,
    cityChoice: a ? (known ?? OTHER) : '',
    otherCity: a && !known ? a.city : '',
    area: a?.area ?? '',
    line1: a?.line1 ?? '',
    landmark: a?.landmark ?? '',
    isDefault: a?.isDefault ?? false,
  };
};

const LINK =
  'inline-flex min-h-11 items-center font-bold underline decoration-line-strong underline-offset-[5px] hover:decoration-current';

/**
 * The customer's saved addresses, each a label on brown paper, with Edit, Make default and Remove; and the form to add
 * one or change one. Checkout starts from the default.
 */
export function AddressBook({
  initial,
  cities,
  defaults,
}: {
  initial: AccountAddress[];
  cities: string[];
  /** For a first address: the customer's own name and number. */
  defaults: { name: string; phone: string };
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [addresses, setAddresses] = useState(initial);
  const [editing, setEditing] = useState<AccountAddress | null>(null);
  const [form, setForm] = useState<Form>(() => formOf(null, cities, defaults));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const [removing, setRemoving] = useState<string | null>(null);
  const full = addresses.length >= MAX_ADDRESSES && !editing;

  const reload = async () => {
    const res = await fetch('/api/v1/account/addresses', { headers: { accept: 'application/json' } });
    if (res.ok) setAddresses(((await res.json()) as { addresses: AccountAddress[] }).addresses);
  };

  const startEdit = (a: AccountAddress | null) => {
    setEditing(a);
    setForm(formOf(a, cities, defaults));
    setErrors({});
    setError(null);
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('input, select')?.focus());
  };

  const toInput = (f: Form, isDefault = f.isDefault) => ({
    label: f.label || null,
    recipientName: f.recipientName,
    phone: f.phone,
    city: f.cityChoice === OTHER ? f.otherCity : f.cityChoice,
    area: f.area,
    line1: f.line1,
    landmark: f.landmark,
    isDefault,
  });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    const parsed = addressInputSchema.safeParse(toInput(form));
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      if (found.city && form.cityChoice === OTHER) found.otherCity = found.city;
      setErrors(found);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setErrors({});
    setPending(true);
    const res = editing
      ? await accountSend<AccountAddress>('PUT', `addresses/${editing.id}`, parsed.data)
      : await accountSend<AccountAddress>('POST', 'addresses', parsed.data);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    showToast({ text: editing ? 'Address saved' : 'Address added', done: true });
    setEditing(null);
    setForm(formOf(null, cities, defaults));
    await reload();
  };

  const makeDefault = async (a: AccountAddress) => {
    const res = await accountSend('PUT', `addresses/${a.id}`, { ...toInput(formOf(a, cities, defaults), true) });
    if (!res.ok) return showToast({ text: res.message, done: false });
    await reload();
  };

  const remove = async (a: AccountAddress) => {
    const res = await accountSend('DELETE', `addresses/${a.id}`);
    setRemoving(null);
    if (!res.ok) return showToast({ text: res.message, done: false });
    if (editing?.id === a.id) startEdit(null);
    showToast({ text: 'Address removed', done: true });
    await reload();
  };

  const set = (key: keyof Form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const field = (key: 'recipientName' | 'phone' | 'otherCity' | 'area' | 'line1' | 'landmark') => ({
    id: key,
    value: form[key],
    onChange: set(key),
    error: errors[key],
  });

  return (
    <>
      {addresses.length > 0 && (
        <ul className="grid gap-x-7 gap-y-9 md:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className="flex min-w-0 flex-col">
              <h2 className="mb-2.5 font-serif text-[21px] leading-tight font-[650] tracking-tight">
                {a.label ?? 'Address'}
              </h2>
              <div className={styles.paper}>
                <address className={styles.label}>
                  <strong>{a.recipientName}</strong>
                  <span>{a.line1}</span>
                  <span>
                    {a.area}, {a.city}
                  </span>
                  {a.landmark && <span>Near {a.landmark.replace(/^near\s+/i, '')}</span>}
                  <span>{formatPakistaniMobile(a.phone)}</span>
                </address>
                {a.isDefault && <span className={styles.stamp}>Default</span>}
              </div>
              {removing === a.id ? (
                <div
                  role="group"
                  aria-label="Remove this address?"
                  className="mt-1.5 flex flex-wrap items-center gap-x-5"
                >
                  <span className="font-semibold">Remove this address?</span>
                  <button type="button" onClick={() => remove(a)} className={cn(LINK, 'text-bad')}>
                    Remove
                  </button>
                  <button type="button" onClick={() => setRemoving(null)} className={LINK}>
                    Keep it
                  </button>
                </div>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-x-5">
                  <button type="button" onClick={() => startEdit(a)} className={LINK}>
                    Edit<span className="sr-only"> {a.label ?? 'address'}</span>
                  </button>
                  {!a.isDefault && (
                    <button type="button" onClick={() => makeDefault(a)} className={LINK}>
                      Make default<span className="sr-only"> ({a.label ?? 'this address'})</span>
                    </button>
                  )}
                  <button type="button" onClick={() => setRemoving(a.id)} className={cn(LINK, 'text-bad')}>
                    Remove<span className="sr-only"> {a.label ?? 'address'}</span>
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {full ? (
        <p className="rounded-3xl bg-soft px-6 py-5 text-ink-3">
          You’ve saved {MAX_ADDRESSES} addresses, the most we keep. Remove one to add another.
        </p>
      ) : (
        <AccountSection title={editing ? `Edit ${editing.label ?? 'address'}` : 'Add an address'}>
          <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-5">
            <div className="grid gap-5 md:grid-cols-2">
              <TextField {...field('recipientName')} label="Full name" autoComplete="name" maxLength={100} />
              <TextField
                {...field('phone')}
                label="Mobile number"
                hint="For the rider."
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="03XX XXXXXXX"
                maxLength={20}
              />
              <div className="flex flex-col gap-3">
                <SelectField
                  id="cityChoice"
                  label="City"
                  value={form.cityChoice}
                  onChange={set('cityChoice')}
                  error={form.cityChoice === OTHER ? undefined : errors.city}
                  options={[
                    { value: '', label: 'Choose your city' },
                    ...cities.map((c) => ({ value: c, label: c })),
                    { value: OTHER, label: 'Other city…' },
                  ]}
                />
                {form.cityChoice === OTHER && (
                  <TextField {...field('otherCity')} label="Your city" autoComplete="address-level2" maxLength={60} />
                )}
                <TextField {...field('area')} label="Area or town" autoComplete="address-level3" maxLength={100} />
              </div>
            </div>
            <TextArea
              {...field('line1')}
              label="House, street and block"
              autoComplete="street-address"
              rows={2}
              maxLength={200}
            />
            <TextField {...field('landmark')} label="Nearest landmark (optional)" maxLength={200} />
            <fieldset className="flex flex-wrap items-center gap-2.5">
              <legend className="float-left mr-2 font-bold">Label</legend>
              {ADDRESS_LABELS.map((l) => (
                <label
                  key={l}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-line-strong px-4 has-checked:border-brand has-checked:bg-brand/4 has-checked:font-semibold"
                >
                  <input
                    type="radio"
                    name="label"
                    value={l}
                    checked={form.label === l}
                    onChange={set('label')}
                    className="size-[18px] accent-brand"
                  />
                  {l}
                </label>
              ))}
            </fieldset>
            {!editing?.isDefault && (
              <CheckboxField
                id="isDefault"
                label="Make this my default address"
                checked={form.isDefault}
                onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))}
              />
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={pending || !hydrated}>
                {pending ? 'Saving…' : 'Save address'}
              </Button>
              {editing && (
                <Button type="button" variant="outline" onClick={() => startEdit(null)}>
                  Cancel
                </Button>
              )}
              <SaveStatus error={error} saved={null} />
            </div>
          </form>
        </AccountSection>
      )}
    </>
  );
}
