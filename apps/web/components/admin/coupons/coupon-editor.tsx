'use client';

import type { AdminCoupon, CouponKind } from '@rp/shared/coupons';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { CheckboxField, FormSection, SaveStatus, SelectField, TextField } from '@/components/forms/fields';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { couponFromForm, couponToForm, type CouponForm } from '@/lib/admin-coupons';
import { useHydrated } from '@/lib/use-hydrated';

const KINDS: { value: CouponKind; label: string }[] = [
  { value: 'PERCENT', label: 'Percentage off' },
  { value: 'FIXED', label: 'Fixed amount off' },
  { value: 'FREE_DELIVERY', label: 'Free delivery' },
];

/**
 * A discount code (design: promotions.html's "New discount code"): add one, or change, switch off or remove it. A code
 * orders have used can't be removed (their totals name it); switching it off stops new uses.
 */
export function CouponEditor({
  coupon,
  categories,
}: {
  coupon?: AdminCoupon;
  categories: { value: string; label: string }[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [form, setForm] = useState<CouponForm>(() => couponToForm(coupon));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const set = <K extends keyof CouponForm>(key: K, value: CouponForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(null);
  };
  const field = (key: Exclude<keyof CouponForm, 'isActive' | 'kind'>) => ({
    id: `coupon-${key}`,
    value: form[key],
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
    error: errors[key],
  });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    const parsed = couponFromForm(form);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setPending(true);
    const res = coupon
      ? await adminApi<AdminCoupon>('PATCH', `coupons/${coupon.id}`, parsed.input)
      : await adminApi<AdminCoupon>('POST', 'coupons', parsed.input);
    setPending(false);
    if (!res.ok) {
      // The API names its fields as the schema does.
      const named: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.errors)) {
        named[
          k === 'percentOff' ? 'percent' : k === 'amountOffPaisa' ? 'amount' : k === 'minOrderPaisa' ? 'minOrder' : k
        ] = v;
      }
      setErrors(named);
      setError(res.message);
      focusFirstError();
      return;
    }
    setErrors({});
    if (coupon) {
      setSaved(`Saved. ${res.data.code} works as set now.`);
      router.refresh();
    } else {
      setForm(couponToForm());
      router.push(`/admin/discounts?saved=${encodeURIComponent(res.data.code)}`);
    }
  };

  const remove = async () => {
    if (!coupon || !window.confirm(`Remove ${coupon.code}? Customers can no longer use it.`)) return;
    setPending(true);
    const res = await adminApi('DELETE', `coupons/${coupon.id}`);
    setPending(false);
    if (!res.ok) return setError(res.message);
    router.push('/admin/discounts');
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <FormSection title={coupon ? `Edit ${coupon.code}` : 'New discount code'}>
        <TextField
          {...field('code')}
          label="Code"
          hint="What customers type: letters, digits and hyphens."
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={30}
          // Orders show a used code by its name.
          readOnly={coupon?.hasOrders}
          className="[&_input]:uppercase"
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-semibold">Type</legend>
          {KINDS.map((k) => (
            <label key={k.value} className="flex min-h-11 items-center gap-2.5 text-[15px] lg:min-h-0">
              <input
                type="radio"
                name="coupon-kind"
                value={k.value}
                checked={form.kind === k.value}
                onChange={() => set('kind', k.value)}
                className="size-[18px] accent-ink"
              />
              {k.label}
            </label>
          ))}
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          {form.kind === 'PERCENT' && (
            <TextField
              {...field('percent')}
              label="Percent off (%)"
              hint="1 to 100."
              inputMode="numeric"
              maxLength={3}
            />
          )}
          {form.kind === 'FIXED' && (
            <TextField {...field('amount')} label="Amount off (Rs)" inputMode="decimal" maxLength={12} />
          )}
          <TextField
            {...field('minOrder')}
            label="Minimum order (Rs, optional)"
            hint="On the books, before delivery."
            inputMode="decimal"
            maxLength={12}
          />
        </div>
        <SelectField
          id="coupon-categoryId"
          label="Applies to"
          value={form.categoryId}
          onChange={(e) => set('categoryId', e.target.value)}
          error={errors.categoryId}
          options={[{ value: '', label: 'The whole store' }, ...categories]}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField {...field('startsOn')} label="Starts (optional)" type="date" />
          <TextField {...field('endsOn')} label="Ends (optional)" hint="Works to the end of this day." type="date" />
          <TextField
            {...field('perCustomerLimit')}
            label="Uses per customer (optional)"
            hint="Counted by phone number."
            inputMode="numeric"
            maxLength={4}
          />
          <TextField
            {...field('usageLimit')}
            label="Uses in all (optional)"
            hint="Cancelled orders give theirs back."
            inputMode="numeric"
            maxLength={8}
          />
        </div>
        <CheckboxField
          id="coupon-active"
          label="Customers can use it"
          checked={form.isActive}
          onChange={(e) => set('isActive', e.target.checked)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || !hydrated}>
            {pending ? 'Saving…' : coupon ? 'Save code' : 'Create code'}
          </Button>
          {coupon && !coupon.hasOrders && (
            <Button type="button" variant="link" disabled={pending} onClick={remove}>
              Remove code
            </Button>
          )}
          <SaveStatus error={error} saved={saved} />
        </div>
        {coupon?.hasOrders && (
          <p className="text-sm text-ink-3">
            Orders have used it, so it stays and keeps its name: untick “Customers can use it” to stop new uses.
          </p>
        )}
      </FormSection>
    </form>
  );
}
