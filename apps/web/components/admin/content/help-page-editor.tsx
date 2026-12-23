'use client';

import { helpPageInputSchema } from '@rp/shared/content';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useRef, useState, type FormEvent } from 'react';
import { useFocusFirstError, useUnsavedWarning } from '@/components/forms/form-guard';
import { CheckboxField, FormSection, SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { HelpBody } from '@/components/store/help-body';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { useHydrated } from '@/lib/use-hydrated';

export interface StaffHelpPage {
  slug: string;
  title: string;
  body: string;
  isPublished: boolean;
  updatedAt: string | null;
}

type Form = { title: string; body: string; isPublished: boolean };

/** Writes one help or policy page, with a preview as shoppers will see it. Shoppers see it once it is published. */
export function HelpPageEditor({ page }: { page: StaffHelpPage }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  // What was last saved: compared with the form for the unsaved-changes guard, updated on save.
  const [initial, setInitial] = useState<Form>({ title: page.title, body: page.body, isPublished: page.isPublished });
  const [form, setForm] = useState<Form>(() => ({ title: page.title, body: page.body, isPublished: page.isPublished }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Sent before the page's script runs, the form would go as a plain GET with its fields in the address.
  const hydrated = useHydrated();
  // The preview follows the text when typing pauses, not on every key (it parses up to 20,000 characters).
  const previewBody = useDeferredValue(form.body);
  useUnsavedWarning(JSON.stringify(form) !== JSON.stringify(initial) && !pending);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(null);
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    const parsed = helpPageInputSchema.safeParse(form);
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      setErrors(found);
      setError('Check the highlighted fields.');
      focusFirstError();
      return;
    }
    setPending(true);
    const res = await adminApi<StaffHelpPage>('PUT', `pages/${page.slug}`, parsed.data);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      setError(res.message);
      focusFirstError();
      return;
    }
    setErrors({});
    const savedPage = { title: res.data.title, body: res.data.body, isPublished: res.data.isPublished };
    setForm(savedPage);
    setInitial(savedPage);
    setSaved(res.data.isPublished ? 'Saved. Shoppers see this within a minute.' : 'Saved as a draft.');
    router.refresh();
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid gap-6 xl:grid-cols-2">
      <FormSection title="Page">
        <TextField
          id="title"
          label="Title"
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          error={errors.title}
          maxLength={120}
        />
        <TextArea
          id="body"
          label="Text"
          hint={
            <>
              A blank line starts a new paragraph. <code>## Heading</code> for a section, <code>- item</code> for a
              list, <code>**bold**</code>, and <code>[link text](/delivery)</code> for a link.
            </>
          }
          value={form.body}
          onChange={(e) => set('body', e.target.value)}
          error={errors.body}
          maxLength={20_000}
          rows={18}
          className="[&_textarea]:font-mono [&_textarea]:text-sm"
        />
        <CheckboxField
          id="isPublished"
          label="Published"
          hint="Shown in the store and linked from the footer."
          checked={form.isPublished}
          onChange={(e) => set('isPublished', e.target.checked)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || !hydrated}>
            {pending ? 'Saving…' : 'Save page'}
          </Button>
          <SaveStatus error={error} saved={saved} />
        </div>
      </FormSection>
      <section
        aria-labelledby="preview"
        className="flex flex-col gap-4 rounded-xl border border-line bg-paper p-5 sm:p-6"
      >
        <h2 id="preview" className="text-sm font-bold text-ink-3">
          Preview
        </h2>
        <p className="font-serif text-3xl font-bold">{form.title || 'Untitled'}</p>
        {previewBody.trim() ? <HelpBody body={previewBody} /> : <p className="text-ink-3">Nothing written yet.</p>}
      </section>
    </form>
  );
}
