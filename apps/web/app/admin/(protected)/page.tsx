import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { currentStaff } from '@/lib/admin-session';

/** The admin's home: where to go next. Orders and the dashboard's figures arrive with Phase 3. */
export default async function AdminHome() {
  const { staff } = await currentStaff();
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="font-serif text-3xl font-bold">Welcome, {staff?.name}</h1>
      <p className="text-ink-2">Add books and editions, and keep their prices and stock up to date.</p>
      <Link href="/admin/books" className={buttonVariants()}>
        Books and editions
      </Link>
    </div>
  );
}
