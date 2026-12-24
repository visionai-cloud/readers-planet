'use client';

import { duplicateReason, type DuplicatePair } from '@rp/shared/duplicates';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/admin/badge';
import { SaveStatus } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminSend } from '@/lib/admin-client';
import { AUTHORS_PATH } from '@/lib/admin-taxonomy';

const books = (n: number) => `${n} book${n === 1 ? '' : 's'}`;
const pairKey = (p: DuplicatePair) => [p.keep.id, p.other.id].sort().join(':');

/**
 * People who may be one person (design: admin/authors.html, Possible duplicates), the one with more books on the left
 * as the one to keep. Merge moves the other's books, page address and spellings to them; Swap keeps the other one
 * instead; Not the same stops suggesting the pair.
 */
export function PossibleDuplicates({ pairs: initial }: { pairs: DuplicatePair[] }) {
  const router = useRouter();
  const [pairs, setPairs] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  /** Done: the pairs that are settled go, and the list behind is refreshed. */
  const finish = (message: string, gone: (q: DuplicatePair) => boolean) => {
    setPairs((all) => all.filter((q) => !gone(q)));
    setDone(message);
    router.refresh();
  };

  const merge = async (p: DuplicatePair) => {
    const ok = window.confirm(
      `Merge ${p.other.name} into ${p.keep.name}? ${p.other.name}’s ${books(p.other.workCount)} move to ${p.keep.name}, ` +
        `and ${p.other.name}’s page leads to ${p.keep.name}’s. This can’t be undone.`,
    );
    if (!ok || busy) return;
    setBusy(pairKey(p));
    setError(null);
    setDone(null);
    const res = await adminSend('POST', `contributors/${p.other.id}/merge`, { into: p.keep.id });
    setBusy(null);
    if (!res.ok) return setError(res.message);
    // Every pair with the merged person goes: they are no longer there.
    finish(`${p.other.name} merged into ${p.keep.name}.`, (q) => q.keep.id === p.other.id || q.other.id === p.other.id);
  };

  const distinct = async (p: DuplicatePair) => {
    if (busy) return;
    setBusy(pairKey(p));
    setError(null);
    setDone(null);
    const res = await adminSend('POST', 'contributors/distinct', { a: p.keep.id, b: p.other.id });
    setBusy(null);
    if (!res.ok) return setError(res.message);
    finish(`${p.keep.name} and ${p.other.name} are kept apart.`, (q) => pairKey(q) === pairKey(p));
  };

  const swap = (p: DuplicatePair) =>
    setPairs((all) => all.map((q) => (pairKey(q) === pairKey(p) ? { ...q, keep: q.other, other: q.keep } : q)));

  if (!pairs.length && !done && !error) return null;
  return (
    <section aria-labelledby="duplicates" className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <h2 id="duplicates" className="font-serif text-lg font-bold">
          Possible duplicates
        </h2>
        {pairs.length > 0 && <Badge tone="warn">{pairs.length === 1 ? '1 pair' : `${pairs.length} pairs`}</Badge>}
        <p className="text-sm text-ink-3">
          The same person typed two ways on different books. Check each, then merge them or say they’re different.
        </p>
      </div>
      {pairs.length > 0 && (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line bg-[#f7f8fa] text-xs text-ink-2">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-bold">
                  Keep
                </th>
                <th scope="col" className="px-3 py-2.5 font-bold">
                  Possible duplicate
                </th>
                <th scope="col" className="px-3 py-2.5 font-bold">
                  Why
                </th>
                <th scope="col" className="px-4 py-2.5 font-bold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {pairs.map((p) => (
                <tr key={pairKey(p)}>
                  {[p.keep, p.other].map((who, i) => (
                    <td key={who.id} className={i === 0 ? 'px-4 py-3' : 'px-3 py-3'}>
                      <Link
                        href={`${AUTHORS_PATH}/${who.id}`}
                        className="font-semibold underline-offset-2 hover:underline"
                      >
                        {who.name}
                      </Link>
                      {who.nameUr && (
                        <span lang="ur" dir="rtl" className="ml-2 font-urdu text-ink-2">
                          {who.nameUr}
                        </span>
                      )}
                      <span className="block text-xs text-ink-3">{books(who.workCount)}</span>
                    </td>
                  ))}
                  <td className="px-3 py-3 text-ink-2">{duplicateReason(p.why)}</td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap justify-end gap-2">
                      <Button type="button" size="sm" disabled={busy !== null} onClick={() => void merge(p)}>
                        {busy === pairKey(p) ? 'Working…' : 'Merge'}
                        <span className="sr-only">
                          {' '}
                          {p.other.name} into {p.keep.name}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy !== null}
                        onClick={() => swap(p)}
                      >
                        Swap<span className="sr-only">: keep {p.other.name} instead</span>
                      </Button>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        disabled={busy !== null}
                        onClick={() => void distinct(p)}
                      >
                        Not the same
                        <span className="sr-only">
                          : {p.keep.name} and {p.other.name}
                        </span>
                      </Button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="px-4 has-[p:not(:empty)]:py-3">
        <SaveStatus error={error} saved={done} />
      </div>
    </section>
  );
}
