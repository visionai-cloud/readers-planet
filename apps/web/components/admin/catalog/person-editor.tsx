'use client';

import { contributorPatchSchema, type AdminContributor } from '@rp/shared/catalog-admin';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { FormSection, SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { addressPart, aliasesFromText, AUTHORS_PATH } from '@/lib/admin-taxonomy';
import { authorHref } from '@/lib/routes';
import { useHydrated } from '@/lib/use-hydrated';

type Form = { name: string; nameUr: string; slug: string; tagline: string; bio: string; aliases: string };

const toForm = (p: AdminContributor): Form => ({
  name: p.name,
  nameUr: p.nameUr ?? '',
  slug: p.slug,
  tagline: p.tagline ?? '',
  bio: p.bio ?? '',
  aliases: p.aliases.join('\n'),
});

/**
 * A person's names, page address, the line under their name, bio and other spellings (for search and import). Delete
 * only when uncredited.
 */
export function PersonEditor({ person }: { person: AdminContributor }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [form, setForm] = useState<Form>(() => toForm(person));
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
  // Blank keeps the current address, as the API does.
  const slug = addressPart(form.slug, person.slug);
  const moves = slug !== person.slug;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    const parsed = contributorPatchSchema.safeParse({
      name: form.name,
      nameUr: form.nameUr,
      slug: form.slug.trim() || undefined,
      tagline: form.tagline,
      bio: form.bio,
      aliases: aliasesFromText(form.aliases),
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
    const res = await adminApi<AdminContributor>('PATCH', `catalog/contributors/${person.id}`, parsed.data);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    setErrors({});
    setForm(toForm(res.data));
    setSaved(moves ? 'Saved. Their old address now leads here.' : 'Saved.');
    router.refresh();
  };

  const remove = async () => {
    if (!window.confirm(`Delete ${person.name}? This can’t be undone.`)) return;
    setPending(true);
    const res = await adminApi('DELETE', `catalog/contributors/${person.id}`);
    setPending(false);
    if (!res.ok) return setError(res.message);
    router.push(AUTHORS_PATH);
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
            label="Page address"
            hint={`${authorHref(slug)}${moves ? '. The old address will redirect here.' : ''}`}
            spellCheck={false}
            autoCapitalize="none"
            maxLength={80}
          />
          <TextArea
            {...field('aliases')}
            label="Other spellings (optional)"
            hint="One a line, like J. Clear. Search and spreadsheet imports find them by these too."
            className="md:row-span-2"
          />
          <TextField
            {...field('tagline')}
            label="Under their name (optional)"
            hint="A few words on their page, like “Novelist and screenwriter”."
            maxLength={120}
            className="md:col-span-2"
          />
          <TextArea {...field('bio')} label="About them (optional)" maxLength={5000} className="md:col-span-2" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || !hydrated}>
            {pending ? 'Saving…' : 'Save'}
          </Button>
          <Button type="button" variant="link" disabled={pending} onClick={remove}>
            Delete {person.name}
          </Button>
          <SaveStatus error={error} saved={saved} />
        </div>
      </FormSection>
    </form>
  );
}
