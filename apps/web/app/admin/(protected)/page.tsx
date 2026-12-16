import type { AdminOrderList } from '@rp/shared/admin-orders';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { adminGet, currentStaff } from '@/lib/admin-session';
import { optional } from '@/lib/api';

/** The admin's home: what is waiting (orders to confirm and to ship), and the way to the books. */
export default async function AdminHome() {
  const [{ staff }, counts] = await Promise.all([
    currentStaff(),
    optional(adminGet<AdminOrderList['counts']>('v1/admin/orders/counts'), 'order counts'),
  ]);
  return (
    <div className="flex flex-col items-start gap-6">
      <h1 className="font-serif text-3xl font-bold">Welcome, {staff?.name}</h1>
      {counts && (
        <ul className="grid w-full gap-4 sm:grid-cols-3 lg:max-w-4xl" aria-label="Waiting for you">
          <li>
            <Link
              href="/admin/orders"
              className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-5 hover:border-ink"
            >
              <span className="text-3xl font-extrabold tabular-nums">{counts.toConfirm}</span>
              <span className="font-semibold">{counts.toConfirm === 1 ? 'order' : 'orders'} to confirm by phone</span>
            </Link>
          </li>
          <li>
            <Link
              href="/admin/orders?view=to-verify"
              className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-5 hover:border-ink"
            >
              <span className="text-3xl font-extrabold tabular-nums">{counts.toVerify}</span>
              <span className="font-semibold">
                {counts.toVerify === 1 ? 'bank transfer receipt' : 'bank transfer receipts'} to check
              </span>
            </Link>
          </li>
          <li>
            <Link
              href="/admin/orders?view=to-ship"
              className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-5 hover:border-ink"
            >
              <span className="text-3xl font-extrabold tabular-nums">{counts.toShip}</span>
              <span className="font-semibold">{counts.toShip === 1 ? 'order' : 'orders'} to ship</span>
            </Link>
          </li>
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        <Link href="/admin/orders" className={buttonVariants()}>
          Orders
        </Link>
        <Link href="/admin/books" className={buttonVariants({ variant: 'outline' })}>
          Books and editions
        </Link>
      </div>
    </div>
  );
}
