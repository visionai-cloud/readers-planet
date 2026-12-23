'use client';

import type { AdminLookupItem, AdminSupplierOption } from '@rp/shared/catalog-admin';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { adminLookup, adminSend } from '@/lib/admin-client';
import { inputClass } from '@/components/forms/fields';

const MIN_CHARS = 2;
const DELAY_MS = 250;

/** What each list's lookup finds, and how its items read. */
type Items = { contributors: AdminLookupItem; publishers: AdminLookupItem; suppliers: AdminSupplierOption };
const WORDS = {
  contributors: { noun: 'person', placeholder: 'Name, Urdu name or other spelling…' },
  publishers: { noun: 'publisher', placeholder: 'Publisher name…' },
  suppliers: { noun: 'supplier', placeholder: 'Supplier name…' },
} as const;

/**
 * Finds a person, publisher or supplier as staff type (names, Urdu names and other spellings, as the store's search
 * matches them), or adds a new one with the typed name. Results are buttons in a list, announced as they arrive.
 */
export function LookupPicker<K extends keyof Items>({
  kind,
  label,
  onPick,
  hint,
  error: fieldError,
}: {
  kind: K;
  /** "Add a person", "Publisher". */
  label: string;
  onPick: (item: Items[K]) => void;
  /** A line under the label. */
  hint?: string;
  /** What is wrong (none picked, say): shown under the box, which is marked invalid so it gets the focus. */
  error?: string;
}) {
  const id = useId();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; items: Items[K][] | null } | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const term = q.trim();
  const searching = term.length >= MIN_CHARS;

  useEffect(() => {
    if (!searching) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const items = await adminLookup<Items[K]>(kind, term, controller.signal);
      if (!controller.signal.aborted) setFound({ q: term, items });
    }, DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [kind, term, searching]);

  const pick = (item: Items[K]) => {
    onPick(item);
    setQ('');
    setFound(null);
    setError(null);
  };

  const add = async () => {
    setAdding(true);
    setError(null);
    const res = await adminSend<Items[K]>('POST', kind, { name: term });
    setAdding(false);
    if (res.ok) pick(res.data);
    else setError(res.errors.name ?? res.message);
  };

  const current = searching && found?.q === term ? found.items : undefined;
  const exact = current?.some((i) => i.name.toLowerCase() === term.toLowerCase());
  const { noun, placeholder } = WORDS[kind];

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-[13px] text-ink-3">
          {hint}
        </p>
      )}
      <input
        id={id}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          // Enter here must not submit the whole form.
          if (e.key === 'Enter') e.preventDefault();
        }}
        placeholder={placeholder}
        autoComplete="off"
        aria-describedby={[hint && `${id}-hint`, fieldError && `${id}-error`, `${id}-results`]
          .filter(Boolean)
          .join(' ')}
        aria-invalid={fieldError ? true : undefined}
        className={inputClass}
      />
      <div id={`${id}-results`} aria-live="polite" className="flex flex-col gap-1">
        {searching && current === undefined && <p className="text-sm text-ink-3">Searching…</p>}
        {current === null && (
          <p className="text-sm font-semibold text-bad">Searching failed. Check your connection and type again.</p>
        )}
        {current && current.length === 0 && !exact && (
          <p className="text-sm text-ink-3">
            No {noun} matches “{term}”.
          </p>
        )}
        {current && current.length > 0 && (
          <ul className="flex flex-col overflow-hidden rounded-[10px] border border-line-strong" aria-label="Matches">
            {current.map((item) => (
              <li key={item.id} className="border-b border-line last:border-b-0">
                <button
                  type="button"
                  onClick={() => pick(item)}
                  className="flex min-h-11 w-full touch-manipulation flex-wrap items-center gap-x-3 px-3.5 py-2 text-left break-words outline-offset-[-3px] hover:bg-soft"
                >
                  <span className="font-semibold">{item.name}</span>
                  {'nameUr' in item && item.nameUr && (
                    <span lang="ur" dir="rtl" className="font-urdu text-ink-2">
                      {item.nameUr}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {current && !exact && (
          <div>
            <Button type="button" variant="outline" size="sm" disabled={adding} onClick={add}>
              {adding ? 'Adding…' : `Add “${term}” as a new ${noun}`}
            </Button>
          </div>
        )}
        {error && <p className="text-sm font-semibold text-bad">{error}</p>}
      </div>
      {fieldError && (
        <p id={`${id}-error`} className="text-sm font-semibold text-bad">
          {fieldError}
        </p>
      )}
    </div>
  );
}
