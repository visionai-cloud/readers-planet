import type { AdminEdition } from '@rp/shared/catalog-admin';
import { editionState } from '@/lib/admin-books';
import type { StockTone } from '@/lib/stock';

const DOT: Record<StockTone, string> = { ok: 'bg-ok', warn: 'bg-warn', pre: 'bg-pre', out: 'bg-faint' };

/** An edition's state as a dot and its words (the words alone carry the meaning). */
export function EditionStatus({ edition }: { edition: Pick<AdminEdition, 'isActive' | 'stockQty' | 'supply'> }) {
  const { label, tone } = editionState(edition);
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${DOT[tone]}`} />
      {label}
    </span>
  );
}
