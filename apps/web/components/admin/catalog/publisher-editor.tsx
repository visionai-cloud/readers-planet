'use client';

import { publisherPatchSchema, type AdminPublisher } from '@rp/shared/catalog-admin';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { FormSection, SaveStatus, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { PUBLISHERS_PATH } from '@/lib/admin-taxonomy';
import { useHydrated } from '@/lib/use-hydrated';

type Form = { name: string; nameUr: string; slug: string };

const toForm = (p: AdminPublisher): Form => ({ name: p.name, nameUr: p.nameUr ?? '', slug: p.slug });

/** A publisher's names and the address part the store's publisher filter uses. Delete only when no edition names it. */
export function PublisherEditor({ publisher }: { publisher: AdminPublisher }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [form, setForm] = useState<Form>(() => toForm(publisher));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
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
    const parsed = publisherPatchSchema.safeParse({
      name: form.name,
      nameUr: form.nameUr,
      slug: form.slug.trim() || undefined,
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
    const res = await adminApi<AdminPublisher>('PATCH', `catalog/publishers/${publisher.id}`, parsed.data);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    setErrors({});
    setForm(toForm(res.data));
    setSaved('Saved.');
    router.refresh();
  };

  const remove = async () => {
    if (!window.confirm(`Delete ${publisher.name}? This can’t be undone.`)) return;
    setPending(true);
    const res = await adminApi('DELETE', `catalog/publishers/${publisher.id}`);
    setPending(false);
    if (!res.ok) return setError(res.message);
    router.push(PUBLISHERS_PATH);
    router.refresh();
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <FormSection title="Details">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField {...field('name')} label="Name" maxLength={200} />
          <TextField {...field('nameUr')} label="Urdu name (optional)" lang="ur" dir="rtl" maxLength={200} />
          <TextField
            {...field('slug')}
            label="Address part"
            hint="Used in the store’s publisher filter, like ?publisher=penguin. Changing it breaks filtered links."
            spellCheck={false}
            autoCapitalize="none"
            maxLength={80}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || !hydrated}>
            {pending ? 'Saving…' : 'Save'}
          </Button>
          <Button type="button" variant="link" disabled={pending} onClick={remove}>
            Delete {publisher.name}
          </Button>
          <SaveStatus error={error} saved={saved} />
        </div>
      </FormSection>
    </form>
  );
}
