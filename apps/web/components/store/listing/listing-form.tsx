'use client';

import { useRouter } from 'next/navigation';
import { useTransition, type ComponentProps, type FormEvent } from 'react';
import { queryString } from '@/lib/routes';

type Props = Omit<ComponentProps<'form'>, 'action' | 'method' | 'onChange' | 'onSubmit'> & {
  /** The listing's path; the form's fields become its query. */
  action: string;
  /** Called after the shopper submits (the filter sheet closes). */
  onApplied?: () => void;
};

/**
 * The filter and sort form of a listing: a plain GET form, so it works before JavaScript loads. With JavaScript, a
 * ticked box or a new sort applies at once, without a full page load or losing the scroll position; price fields
 * apply on Enter or their button. Render it with a `key` of the current URL, so its fields reset after navigation.
 */
export function ListingForm({ action, onApplied, children, ...props }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const apply = (form: HTMLFormElement) => {
    const params: Record<string, string[]> = {};
    for (const [key, value] of new FormData(form)) {
      if (typeof value === 'string' && value.trim()) (params[key] ??= []).push(value.trim());
    }
    startTransition(() => router.push(action + queryString(params), { scroll: false }));
  };

  return (
    <form
      {...props}
      action={action}
      method="get"
      aria-busy={pending}
      onChange={(e: FormEvent<HTMLFormElement>) => {
        const field = e.target as HTMLInputElement | HTMLSelectElement;
        if (field.type === 'checkbox' || field.tagName === 'SELECT') apply(e.currentTarget);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        apply(e.currentTarget);
        onApplied?.();
      }}
    >
      {children}
    </form>
  );
}
