'use client';

import type { CategoryNode } from '@rp/shared/catalog';
import Link from 'next/link';
import { useId, useState } from 'react';
import { findCategories } from '@/lib/categories';
import { categoryHref } from '@/lib/routes';

/**
 * All categories' search box (design: AllCategories.dc.html): matching categories, each with its trail, as links.
 * `hrefs`: where each path leads instead of its store page (the admin's, to its editor).
 */
export function CategoryFinder({ categories, hrefs }: { categories: CategoryNode[]; hrefs?: Record<string, string> }) {
  const id = useId();
  const [q, setQ] = useState('');
  const found = findCategories(categories, q);
  const searching = q.trim().length >= 2;
  return (
    <div className="flex w-full flex-col gap-1.5 lg:w-[340px]">
      <label htmlFor={`${id}-q`} className="text-sm font-bold">
        Find a category
      </label>
      <input
        id={`${id}-q`}
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Like Partition, CSS or poetry"
        autoComplete="off"
        maxLength={60}
        aria-describedby={`${id}-count`}
        className="h-11 w-full rounded-[10px] border-[1.5px] border-input bg-surface px-3.5"
      />
      <p id={`${id}-count`} aria-live="polite" className="sr-only">
        {searching ? `${found.length} ${found.length === 1 ? 'category' : 'categories'} found` : ''}
      </p>
      {searching && (
        <ul aria-label="Categories found" className="flex flex-col rounded-[10px] border border-line bg-surface py-1">
          {found.length === 0 ? (
            <li className="px-3.5 py-2.5 text-sm text-ink-3">No category has that name.</li>
          ) : (
            found.map((c) => (
              <li key={c.path}>
                <Link
                  href={hrefs?.[c.path] ?? categoryHref(c.path)}
                  className="flex flex-col px-3.5 py-2 hover:bg-soft"
                >
                  <span className="font-semibold">{c.name}</span>
                  {c.trail.length > 0 && <span className="text-[13px] text-ink-3">{c.trail.join(' › ')}</span>}
                </Link>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
