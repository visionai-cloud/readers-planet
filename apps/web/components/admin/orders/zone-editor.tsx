'use client';

import { formatPKR } from '@rp/shared';
import { deliveryFee } from '@rp/shared/checkout';
import type { AdminZone } from '@rp/shared/admin-orders';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { CheckboxField, FormSection, SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { ZONE_FIELDS, zoneFromForm, zoneToForm, type ZoneForm } from '@/lib/admin-orders';
import { useHydrated } from '@/lib/use-hydrated';

/** One delivery zone's form: add a zone, or change or remove one. Checkout charges what it says at once. */
export function ZoneEditor({ zone }: { zone?: AdminZone }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [form, setForm] = useState<ZoneForm>(() => zoneToForm(zone));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const id = (key: string) => `${zone?.id ?? 'new'}-${key}`;
  const field = (key: Exclude<keyof ZoneForm, 'codAllowed'>) => ({
    id: id(key),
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
    const result = zoneFromForm(form);
    if (!result.ok) {
      setErrors(result.errors);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setPending(true);
    const res = zone
      ? await adminApi<AdminZone>('PATCH', `shipping-zones/${zone.id}`, result.data)
      : await adminApi<AdminZone>('POST', 'shipping-zones', result.data);
    setPending(false);
    if (!res.ok) {
      setErrors(Object.fromEntries(Object.entries(res.errors).map(([k, v]) => [ZONE_FIELDS[k] ?? k, v])));
      setError(res.message);
      focusFirstError();
      return;
    }
    setErrors({});
    // The zone as saved (the list behind this form is reloaded, but this form keeps its place and its message).
    setForm(zoneToForm(zone ? res.data : undefined));
    if (zone) setSaved('Saved. Checkout charges this now.');
    router.refresh();
  };

  const remove = async () => {
    if (!zone) return;
    const question = zone.cities.length
      ? `Remove ${zone.name}? Its cities then go to the zone for every other city, if there is one.`
      : `Remove ${zone.name}? Checkout then can’t deliver to any city that isn’t listed in another zone.`;
    if (!window.confirm(question)) return;
    setPending(true);
    const res = await adminApi('DELETE', `shipping-zones/${zone.id}`);
    setPending(false);
    if (!res.ok) return setError(res.message);
    router.refresh();
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <FormSection
        title={zone ? zone.name : 'Add a zone'}
        description={
          zone
            ? zone.cities.length
              ? `${zone.cities.length === 1 ? '1 city' : `${zone.cities.length} cities`}`
              : 'Every city not listed in another zone'
            : 'Leave the cities empty for the zone that covers every city not listed in another.'
        }
      >
        <div className="grid gap-5 md:grid-cols-2">
          <TextField {...field('name')} label="Zone name" hint="For staff only." maxLength={60} />
          <TextArea {...field('cities')} label="Cities" hint="One per line." rows={3} />
          <TextField {...field('firstKg')} label="First kilo (Rs)" inputMode="decimal" />
          <TextField {...field('extraKg')} label="Each kilo after that (Rs)" inputMode="decimal" />
          <TextField
            {...field('freeOver')}
            label="Free delivery from (Rs)"
            hint="The order subtotal. Blank: never free."
            inputMode="decimal"
          />
          <div className="grid grid-cols-2 gap-4">
            <TextField {...field('etaMin')} label="Delivery, fastest (days)" inputMode="numeric" />
            <TextField {...field('etaMax')} label="Delivery, slowest (days)" inputMode="numeric" />
          </div>
          <TextField {...field('sortOrder')} label="Order in lists" hint="Lower comes first." inputMode="numeric" />
          <CheckboxField
            id={id('cod')}
            label="Cash on delivery allowed"
            checked={form.codAllowed}
            onChange={(e) => setForm((f) => ({ ...f, codAllowed: e.target.checked }))}
          />
        </div>
        {zone && (
          <p className="text-sm text-ink-3">
            A 1.5 kg order costs {formatPKR(deliveryFee(zone, 1_500, 0))} to deliver here
            {zone.freeOverPaisa != null ? `, free from ${formatPKR(zone.freeOverPaisa)}` : ''}.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || !hydrated}>
            {pending ? 'Saving…' : zone ? 'Save zone' : 'Add zone'}
          </Button>
          {zone && (
            <Button type="button" variant="link" disabled={pending} onClick={remove}>
              Remove zone
            </Button>
          )}
          <SaveStatus error={error} saved={saved} />
        </div>
      </FormSection>
    </form>
  );
}
