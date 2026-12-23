'use client';

import { CONTRIBUTOR_ROLES, type ContributorRole } from '@rp/shared/catalog';
import type { AdminCategory, AdminWork } from '@rp/shared/catalog-admin';
import { ArrowDownIcon, ArrowUpIcon, XIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  bookEditHref,
  categoryLabel,
  languageOptions,
  workFromForm,
  workToForm,
  type WorkForm,
} from '@/lib/admin-books';
import { adminSend } from '@/lib/admin-client';
import { CheckboxField, FormSection, SaveStatus, SelectField, TextArea, TextField } from '@/components/forms/fields';
import { useFocusFirstError, useUnsavedWarning } from '@/components/forms/form-guard';
import { LookupPicker } from './lookup-picker';
import { useHydrated } from '@/lib/use-hydrated';

const ROLE_LABELS: Record<ContributorRole, string> = {
  AUTHOR: 'Author',
  TRANSLATOR: 'Translator',
  EDITOR: 'Editor',
  ILLUSTRATOR: 'Illustrator',
  COMPILER: 'Compiler',
  FOREWORD: 'Foreword',
};

/**
 * A book's own details, shared by every edition: titles, language, description, web address, whether the store shows
 * it, its people in order, and its categories. Adds a book (then opens it) or saves changes to one.
 */
export function WorkFormView({ work, categories }: { work?: AdminWork; categories: AdminCategory[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [saved, setSavedForm] = useState<WorkForm>(() => workToForm(work));
  const [form, setForm] = useState<WorkForm>(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  useUnsavedWarning(JSON.stringify(form) !== JSON.stringify(saved));
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();

  const set = <K extends keyof WorkForm>(key: K, value: WorkForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setSavedMessage(null);
  };
  const byId = new Map(categories.map((c) => [c.id, c]));
  const categoryOptions = categories.map((c) => ({ value: c.id, label: categoryLabel(c, byId) }));
  const people = form.contributors;
  const move = (from: number, to: number) => {
    const next = [...people];
    const [person] = next.splice(from, 1);
    next.splice(to, 0, person!);
    set('contributors', next);
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    setSavedMessage(null);
    const result = workFromForm(form);
    if (!result.ok) {
      setErrors(result.errors);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setErrors({});
    setPending(true);
    const res = work
      ? await adminSend<AdminWork>('PATCH', `works/${work.id}`, result.data)
      : await adminSend<AdminWork>('POST', 'works', result.data);
    if (!res.ok) {
      setPending(false);
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    const next = workToForm(res.data);
    setSavedForm(next);
    if (!work) {
      // Stays pending while the new book's page loads: a second click would add the book twice.
      router.push(bookEditHref(res.data.id));
      return;
    }
    setPending(false);
    setForm(next);
    setSavedMessage('Saved.');
    router.refresh();
  };

  const slugChanged = work && form.slug.trim() !== work.slug;

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-6">
      <FormSection title="About the book" description="Shared by every edition.">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField
            id="title"
            label="Title"
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            error={errors.title}
            required
            maxLength={300}
          />
          <TextField
            id="titleUr"
            label="Urdu title"
            hint="Optional. In Urdu script."
            lang="ur"
            dir="rtl"
            value={form.titleUr}
            onChange={(e) => set('titleUr', e.target.value)}
            error={errors.titleUr}
            maxLength={300}
            className="[&_input]:font-urdu"
          />
          <SelectField
            id="originalLanguage"
            label="Original language"
            hint="The language it was written in. Translations are editions in their own language."
            value={form.originalLanguage}
            onChange={(e) => set('originalLanguage', e.target.value)}
            error={errors.originalLanguage}
            options={languageOptions(form.originalLanguage).map((l) => ({ value: l.code, label: l.name }))}
          />
          <TextField
            id="slug"
            label="Web address"
            hint={
              slugChanged
                ? 'The old address will keep working and send people here.'
                : work
                  ? `The book’s page is at /books/${work.slug}.`
                  : 'Leave blank to make one from the title.'
            }
            value={form.slug}
            onChange={(e) => set('slug', e.target.value)}
            error={errors.slug}
            autoCapitalize="none"
            spellCheck={false}
            maxLength={120}
          />
        </div>
        <TextArea
          id="description"
          label="Description"
          hint="Shown on the book’s page."
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          error={errors.description}
          maxLength={10_000}
          rows={6}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-bold">Goodreads rating (optional)</legend>
          <p className="text-[13px] text-ink-3">
            Copy both numbers from the book’s Goodreads page. Shown with the stars on the book and its cards, with a
            link to read the reviews there.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              id="goodreadsRating"
              label="Average rating"
              hint="Like 4.27"
              inputMode="decimal"
              value={form.goodreadsRating}
              onChange={(e) => set('goodreadsRating', e.target.value)}
              error={errors.goodreadsRating}
              maxLength={4}
            />
            <TextField
              id="goodreadsCount"
              label="Number of ratings"
              hint="Like 48,210"
              inputMode="numeric"
              value={form.goodreadsCount}
              onChange={(e) => set('goodreadsCount', e.target.value)}
              error={errors.goodreadsCount}
              maxLength={13}
            />
          </div>
        </fieldset>
        <CheckboxField
          id="isActive"
          label="Show on the store"
          hint="A book also needs a category and a visible edition before shoppers can see it."
          checked={form.isActive}
          onChange={(e) => set('isActive', e.target.checked)}
        />
      </FormSection>

      <FormSection title="People" description="In the order shown on the book. The first author appears on cards.">
        {people.length > 0 && (
          <ol className="flex flex-col gap-2" aria-label="People on this book">
            {people.map((p, i) => (
              <li
                key={`${p.id}:${i}`}
                className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line-strong p-2 pl-3.5"
              >
                <span className="min-w-0 flex-1 font-semibold break-words">{p.name}</span>
                <label className="sr-only" htmlFor={`role-${i}`}>
                  Role of {p.name}
                </label>
                <select
                  id={`role-${i}`}
                  value={p.role}
                  onChange={(e) =>
                    set(
                      'contributors',
                      people.map((q, j) => (j === i ? { ...q, role: e.target.value as ContributorRole } : q)),
                    )
                  }
                  className="h-11 rounded-lg border-[1.5px] border-input bg-surface px-2.5 text-base"
                >
                  {CONTRIBUTOR_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  disabled={i === 0}
                  onClick={() => move(i, i - 1)}
                  aria-label={`Move ${p.name} up`}
                >
                  <ArrowUpIcon aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  disabled={i === people.length - 1}
                  onClick={() => move(i, i + 1)}
                  aria-label={`Move ${p.name} down`}
                >
                  <ArrowDownIcon aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  onClick={() =>
                    set(
                      'contributors',
                      people.filter((_, j) => j !== i),
                    )
                  }
                  aria-label={`Remove ${p.name}`}
                >
                  <XIcon aria-hidden />
                </Button>
              </li>
            ))}
          </ol>
        )}
        {errors.contributors && <p className="text-sm font-semibold text-bad">{errors.contributors}</p>}
        <LookupPicker
          kind="contributors"
          label="Add a person"
          onPick={(item) =>
            set('contributors', [
              ...people,
              // Most people added are authors; the role can be changed in the list.
              { id: item.id, name: item.name, role: 'AUTHOR' },
            ])
          }
        />
      </FormSection>

      <FormSection
        title="Categories"
        description="The main category gives the book’s breadcrumb. A book with no category stays off the store."
      >
        <SelectField
          id="primaryCategory"
          label="Main category"
          value={form.primaryCategory}
          onChange={(e) => set('primaryCategory', e.target.value)}
          error={errors.primaryCategory ?? errors.categories}
          options={[{ value: '', label: 'None yet' }, ...categoryOptions]}
        />
        {form.otherCategories.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Other categories">
            {form.otherCategories.map((cid) => {
              const c = byId.get(cid);
              const name = c ? categoryLabel(c, byId) : 'Unknown category';
              return (
                <li
                  key={cid}
                  className="flex items-center gap-1 rounded-full border border-line-strong bg-soft py-0.5 pr-0.5 pl-3.5 text-sm font-semibold"
                >
                  {name}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 rounded-full"
                    onClick={() =>
                      set(
                        'otherCategories',
                        form.otherCategories.filter((x) => x !== cid),
                      )
                    }
                    aria-label={`Remove ${name}`}
                  >
                    <XIcon aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <SelectField
          id="addCategory"
          label="Also list it under"
          value=""
          onChange={(e) => {
            const cid = e.target.value;
            if (cid && cid !== form.primaryCategory && !form.otherCategories.includes(cid)) {
              set('otherCategories', [...form.otherCategories, cid]);
            }
          }}
          options={[
            { value: '', label: 'Choose a category' },
            ...categoryOptions.filter(
              (o) => o.value !== form.primaryCategory && !form.otherCategories.includes(o.value),
            ),
          ]}
        />
      </FormSection>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending || !hydrated}>
          {pending ? 'Saving…' : work ? 'Save book' : 'Add book'}
        </Button>
        <SaveStatus error={error} saved={savedMessage} />
      </div>
    </form>
  );
}
