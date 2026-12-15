'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ComponentProps, type FormEvent } from 'react';
import { formHref } from '@/lib/listing';
import { useListingTransition } from './listing-pending';

type Props = Omit<ComponentProps<'form'>, 'action' | 'method' | 'onChange' | 'onSubmit'> & {
  /** The listing's path; the form's fields become its query. */
  action: string;
  /** The current listing URL: when it changes (a chip, Clear all, back), the fields reset to match it. */
  stateKey: string;
  /** Called after the shopper submits (the filter sheet closes). */
  onApplied?: () => void;
};

/**
 * The filter and sort form of a listing: a plain GET form, so it works before JavaScript loads. With JavaScript, a
 * ticked box or a new sort applies at once, without a full page load or losing the scroll position; price fields
 * apply on Enter or their button. The form stays mounted across these changes, so keyboard focus stays put.
 */
export function ListingForm({ action, stateKey, onApplied, children, ...props }: Props) {
  const router = useRouter();
  const { pending, startTransition } = useListingTransition();
  const form = useRef<HTMLFormElement>(null);

  // The fields are uncontrolled: after the URL changes, put them back to its values (their new defaults). Not on the
  // first mount: a choice made while the page was still loading would be undone.
  const shownKey = useRef(stateKey);
  useEffect(() => {
    if (shownKey.current === stateKey) return;
    shownKey.current = stateKey;
    form.current?.reset();
  }, [stateKey]);

  const apply = (el: HTMLFormElement) => {
    const fields = [...new FormData(el)].filter((f): f is [string, string] => typeof f[1] === 'string');
    startTransition(() => router.push(formHref(action, fields), { scroll: false }));
  };

  return (
    <form
      {...props}
      ref={form}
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
