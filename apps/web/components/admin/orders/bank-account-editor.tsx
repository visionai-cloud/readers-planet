'use client';

import { bankAccountInputSchema, formatIban, type AdminBankAccount } from '@rp/shared/payments';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { CheckboxField, FormSection, SaveStatus, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { useHydrated } from '@/lib/use-hydrated';

type Form = {
  accountTitle: string;
  bankName: string;
  accountNumber: string;
  iban: string;
  isActive: boolean;
  sortOrder: string;
};

const toForm = (a?: AdminBankAccount): Form => ({
  accountTitle: a?.accountTitle ?? '',
  bankName: a?.bankName ?? '',
  accountNumber: a?.accountNumber ?? '',
  iban: a?.iban ? formatIban(a.iban) : '',
  isActive: a?.isActive ?? true,
  sortOrder: String(a?.sortOrder ?? 0),
});

/** One bank account customers can pay into: add one, or change or remove it. */
export function BankAccountEditor({ account }: { account?: AdminBankAccount }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [form, setForm] = useState<Form>(() => toForm(account));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const id = (key: string) => `${account?.id ?? 'new'}-${key}`;
  const field = (key: Exclude<keyof Form, 'isActive'>) => ({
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
    const parsed = bankAccountInputSchema.safeParse({ ...form, sortOrder: Number(form.sortOrder) || 0 });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      setErrors(found);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setPending(true);
    const res = account
      ? await adminApi<AdminBankAccount>('PATCH', `bank-accounts/${account.id}`, parsed.data)
      : await adminApi<AdminBankAccount>('POST', 'bank-accounts', parsed.data);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      setError(res.message);
      return;
    }
    setErrors({});
    setForm(toForm(account ? res.data : undefined));
    if (account) setSaved('Saved. Customers see this now.');
    router.refresh();
  };

  const remove = async () => {
    if (!account || !window.confirm(`Remove ${account.bankName} ${account.accountNumber}? Customers stop seeing it.`))
      return;
    setPending(true);
    const res = await adminApi('DELETE', `bank-accounts/${account.id}`);
    setPending(false);
    if (!res.ok) return setError(res.message);
    router.refresh();
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <FormSection
        title={account ? `${account.bankName}, ${account.accountNumber}` : 'Add a bank account'}
        description={account ? (account.isActive ? 'Shown to customers' : 'Hidden from customers') : undefined}
      >
        <div className="grid gap-5 md:grid-cols-2">
          <TextField {...field('accountTitle')} label="Account title" maxLength={100} />
          <TextField {...field('bankName')} label="Bank" maxLength={100} />
          <TextField {...field('accountNumber')} label="Account number" inputMode="numeric" maxLength={40} />
          <TextField
            {...field('iban')}
            label="IBAN (optional)"
            hint="PK, then 22 characters."
            maxLength={34}
            spellCheck={false}
          />
          <TextField {...field('sortOrder')} label="Order in lists" hint="Lower comes first." inputMode="numeric" />
          <CheckboxField
            id={id('active')}
            label="Show to customers"
            checked={form.isActive}
            onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || !hydrated}>
            {pending ? 'Saving…' : account ? 'Save account' : 'Add account'}
          </Button>
          {account && (
            <Button type="button" variant="link" disabled={pending} onClick={remove}>
              Remove account
            </Button>
          )}
          <SaveStatus error={error} saved={saved} />
        </div>
      </FormSection>
    </form>
  );
}
