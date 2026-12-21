'use client';

import { storeSettingsSchema, type StoreSettings } from '@rp/shared/content';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { useFocusFirstError, useUnsavedWarning } from '@/components/forms/form-guard';
import { FormSection, SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';

type Form = Record<keyof StoreSettings, string>;

const toForm = (s: StoreSettings): Form =>
  Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v == null ? '' : String(v)])) as Form;

/**
 * The store's details. Each one shows in the store only once it is filled in: the footer, help pages and homepage
 * leave out anything blank rather than showing a placeholder.
 */
export function SettingsEditor({ settings }: { settings: StoreSettings }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [form, setForm] = useState<Form>(() => toForm(settings));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // What was last saved: the page's own copy until the refreshed page arrives, so leaving right after saving isn't
  // mistaken for unsaved changes.
  const [lastSaved, setLastSaved] = useState<Form>(() => toForm(settings));
  const dirty = JSON.stringify(form) !== JSON.stringify(lastSaved);
  useUnsavedWarning(dirty && !pending);

  const field = (key: keyof Form) => ({
    id: key,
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
    const days = form.returnDays.trim();
    const parsed = storeSettingsSchema.safeParse({
      ...form,
      returnDays: days === '' ? null : /^\d+$/.test(days) ? Number(days) : -1,
    });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      setErrors(found);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setPending(true);
    const res = await adminApi<StoreSettings>('PUT', 'settings', parsed.data);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    setErrors({});
    setForm(toForm(res.data));
    setLastSaved(toForm(res.data));
    setSaved('Saved. The store shows these within a minute.');
    router.refresh();
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex max-w-3xl flex-col gap-6">
      <FormSection title="Contact" description="In the footer and at the end of each help page.">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField
            {...field('supportHours')}
            label="Hours you answer"
            hint="Like Mon–Sat, 10 am – 7 pm. The WhatsApp number is set on the server."
            maxLength={100}
          />
          <TextField {...field('supportEmail')} label="Support email" type="email" spellCheck={false} maxLength={200} />
        </div>
        <TextArea {...field('address')} label="Shop address" hint="For the Contact and Our shop pages." rows={3} />
      </FormSection>

      <FormSection
        title="Returns"
        description="The homepage shows “N-day returns” once this is set and the Returns and refunds page is published."
      >
        <TextField
          {...field('returnDays')}
          label="Days to return a book"
          inputMode="numeric"
          maxLength={2}
          className="max-w-60"
        />
      </FormSection>

      <FormSection title="Social media" description="Full links. Each one shows under Follow us in the footer.">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField
            {...field('instagram')}
            type="url"
            spellCheck={false}
            autoCapitalize="none"
            label="Instagram"
            placeholder="https://instagram.com/…"
            maxLength={300}
          />
          <TextField
            {...field('facebook')}
            type="url"
            spellCheck={false}
            autoCapitalize="none"
            label="Facebook"
            placeholder="https://facebook.com/…"
            maxLength={300}
          />
          <TextField
            {...field('tiktok')}
            type="url"
            spellCheck={false}
            autoCapitalize="none"
            label="TikTok"
            placeholder="https://tiktok.com/@…"
            maxLength={300}
          />
          <TextField
            {...field('youtube')}
            type="url"
            spellCheck={false}
            autoCapitalize="none"
            label="YouTube"
            placeholder="https://youtube.com/@…"
            maxLength={300}
          />
        </div>
      </FormSection>

      <FormSection title="Business" description="At the foot of every page.">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField {...field('legalName')} label="Registered name" maxLength={200} />
          <TextField {...field('ntn')} label="NTN" maxLength={40} />
        </div>
      </FormSection>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save details'}
        </Button>
        <SaveStatus error={error} saved={saved} />
      </div>
    </form>
  );
}
