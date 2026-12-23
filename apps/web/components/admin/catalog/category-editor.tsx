'use client';

import { categoryInputSchema, type AdminCategory } from '@rp/shared/catalog-admin';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { useFocusFirstError } from '@/components/forms/form-guard';
import { CheckboxField, FormSection, SaveStatus, SelectField, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { addressPart, categoryAddress, CATEGORIES_PATH, parentOptions } from '@/lib/admin-taxonomy';
import { useHydrated } from '@/lib/use-hydrated';

type Form = { name: string; nameUr: string; slug: string; parentId: string; sortOrder: string; isActive: boolean };

const toForm = (c?: AdminCategory, parentId = ''): Form => ({
  name: c?.name ?? '',
  nameUr: c?.nameUr ?? '',
  slug: c?.slug ?? '',
  parentId: c ? (c.parentId ?? '') : parentId,
  sortOrder: String(c?.sortOrder ?? 0),
  isActive: c?.isActive ?? true,
});

/**
 * Add a category, or change one: its names, where it sits, its address, its order and whether the store shows it.
 * A new parent or address moves it and everything inside it; the old addresses keep working (they redirect).
 */
export function CategoryEditor({ category, all }: { category?: AdminCategory; all: AdminCategory[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [form, setForm] = useState<Form>(() => toForm(category));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  const id = (key: string) => `${category?.id ?? 'new'}-${key}`;
  const update = (key: keyof Form, value: string | boolean) => {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(null);
  };
  const field = (key: 'name' | 'nameUr' | 'slug' | 'sortOrder') => ({
    id: id(key),
    value: form[key],
    onChange: (e: { target: { value: string } }) => update(key, e.target.value),
    error: errors[key],
  });

  // The address it will have: blank keeps the current one on an edit, and is made from the name for a new one.
  const slug = addressPart(form.slug, category?.slug);
  const address = categoryAddress(all, form.parentId, slug);
  const moves = !!category && (form.parentId !== (category.parentId ?? '') || slug !== category.slug);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    const parsed = categoryInputSchema.safeParse({
      name: form.name,
      nameUr: form.nameUr,
      slug: form.slug.trim() || undefined,
      parentId: form.parentId || null,
      // Blank is 0; anything else must be a whole number (the schema says so), not quietly 0.
      sortOrder: form.sortOrder.trim() === '' ? 0 : Number(form.sortOrder),
      isActive: form.isActive,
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
    const res = category
      ? await adminApi<AdminCategory>('PATCH', `catalog/categories/${category.id}`, parsed.data)
      : await adminApi<AdminCategory>('POST', 'catalog/categories', parsed.data);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    setErrors({});
    if (category) {
      setForm(toForm(res.data));
      setSaved(moves ? 'Saved. Its old address now leads here.' : 'Saved.');
    } else {
      // Ready for the next one, under the same parent.
      setForm(toForm(undefined, form.parentId));
      setSaved(`Added ${res.data.name}.`);
    }
    router.refresh();
  };

  const remove = async () => {
    if (!category || !window.confirm(`Delete the category ${category.name}? This can’t be undone.`)) return;
    setPending(true);
    const res = await adminApi('DELETE', `catalog/categories/${category.id}`);
    setPending(false);
    if (!res.ok) return setError(res.message);
    router.push(CATEGORIES_PATH);
    router.refresh();
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <FormSection
        title={category ? 'Category details' : 'Add a category'}
        description={category ? undefined : 'It appears in the store’s menus once it has books.'}
      >
        <div className="grid gap-5 md:grid-cols-2">
          <TextField {...field('name')} label="Name" maxLength={100} />
          <TextField {...field('nameUr')} label="Urdu name (optional)" lang="ur" dir="rtl" maxLength={100} />
          <SelectField
            id={id('parentId')}
            label="Inside"
            options={parentOptions(all, category)}
            value={form.parentId}
            onChange={(e) => update('parentId', e.target.value)}
            error={errors.parentId}
          />
          <TextField
            {...field('slug')}
            label={category ? 'Address' : 'Address (optional)'}
            hint={
              address
                ? `${address}${moves ? '. Changing it moves the category and everything inside it; old links redirect.' : ''}`
                : 'Made from the name, like literary-fiction.'
            }
            spellCheck={false}
            autoCapitalize="none"
            maxLength={80}
          />
          <TextField
            {...field('sortOrder')}
            label="Order in menus"
            hint="Lower comes first; equal ones go by name."
            inputMode="numeric"
          />
          <CheckboxField
            id={id('active')}
            label="Show in the store"
            hint="Hidden categories, and the books only they hold, don’t appear in the store."
            checked={form.isActive}
            onChange={(e) => update('isActive', e.target.checked)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || !hydrated}>
            {pending ? 'Saving…' : category ? 'Save category' : 'Add category'}
          </Button>
          {category && (
            <Button type="button" variant="link" disabled={pending} onClick={remove}>
              Delete category
            </Button>
          )}
          <SaveStatus error={error} saved={saved} />
        </div>
      </FormSection>
    </form>
  );
}
