import { formatPKR } from '@rp/shared';
import type { AdminCategory } from '@rp/shared/catalog-admin';
import type { AdminCouponList } from '@rp/shared/coupons';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/admin/badge';
import { CouponEditor } from '@/components/admin/coupons/coupon-editor';
import { categoryLabel } from '@/lib/admin-books';
import { couponStatusBadge, couponWhen } from '@/lib/admin-coupons';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Discounts' };

/**
 * Discount codes (design: admin/promotions.html): every code with what it gives, its uses and whether it works now,
 * and the form for a new one, or the one being edited (`?edit=`).
 */
export default async function DiscountsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const [{ items }, { categories }] = await Promise.all([
    adminGet<AdminCouponList>('v1/admin/coupons'),
    adminGet<{ categories: AdminCategory[] }>('v1/admin/catalog/categories'),
  ]);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const categoryOptions = categories
    .map((c) => ({ value: c.id, label: categoryLabel(c, byId) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const editing = typeof params.edit === 'string' ? items.find((c) => c.id === params.edit) : undefined;
  const saved = typeof params.saved === 'string' ? params.saved : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="font-serif text-[28px] font-bold">Discounts</h1>
        <p className="text-ink-2">
          Codes customers type in the cart or at checkout. One code per order. A cancelled order gives its use back.
        </p>
      </div>
      {saved && (
        <p role="status" className="rounded-[10px] bg-ok-soft px-3.5 py-3 text-sm font-semibold text-ok-ink">
          {saved} is ready. Customers can use it as set.
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section
          aria-label="Discount codes"
          className="min-w-0 overflow-hidden rounded-xl border border-line bg-surface"
        >
          {items.length === 0 ? (
            <p className="p-5 text-ink-2">No discount codes yet. Create one with the form.</p>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-line bg-[#f7f8fa] text-xs text-ink-2">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-bold">
                      Code
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Offer
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold">
                      Min. order
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold">
                      Used
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      When
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-bold">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((c) => {
                    const status = couponStatusBadge(c.status);
                    return (
                      <tr
                        key={c.id}
                        className={cn(
                          'border-b border-line last:border-b-0',
                          editing?.id === c.id && 'bg-marigold-soft/50 shadow-[inset_3px_0_0_var(--color-marigold)]',
                        )}
                      >
                        <td className="px-4 py-3">
                          <Link
                            href={`/admin/discounts?edit=${c.id}`}
                            // The code is the link's text; its name says what it does, the code in it.
                            aria-label={`Edit ${c.code}`}
                            aria-current={editing?.id === c.id ? 'true' : undefined}
                            className="font-mono font-bold underline underline-offset-2"
                          >
                            {c.code}
                          </Link>
                        </td>
                        <td className="px-3 py-3">{c.offer}</td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {c.minOrderPaisa ? formatPKR(c.minOrderPaisa) : '—'}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {c.used}
                          {c.usageLimit != null && <span className="text-ink-3"> of {c.usageLimit}</span>}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">{couponWhen(c)}</td>
                        <td className="px-4 py-3">
                          <Badge tone={status.tone}>{status.label}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <div className="flex flex-col gap-3">
          {editing && (
            <Link href="/admin/discounts" className="self-start text-sm font-semibold underline">
              New discount code instead
            </Link>
          )}
          {/* A fresh form for each code, and for a new one. */}
          <CouponEditor key={editing?.id ?? 'new'} coupon={editing} categories={categoryOptions} />
        </div>
      </div>
    </div>
  );
}
