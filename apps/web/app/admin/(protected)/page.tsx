import { staffForPage } from '@/lib/admin-session';

/** The admin's home. The catalog editor (books, covers, import) is the next thing to arrive here. */
export default async function AdminHome() {
  const { staff } = await staffForPage();
  return (
    <div className="flex flex-col gap-2">
      <h1 className="font-serif text-3xl font-bold">Welcome, {staff?.name}</h1>
      <p className="text-ink-2">You’re signed in to the Readers Planet admin. Catalog editing arrives here next.</p>
    </div>
  );
}
