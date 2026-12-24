import type { PrismaClient } from '@rp/db';
import type { CustomerNoteInput, CustomerNoteView } from '@rp/shared/admin-customers';

// Staff's notes on a customer's number (design: admin/customers.html, Notes): on the customer's panel, and on each of
// their orders for whoever calls to confirm.

const BY = { updatedBy: { select: { name: true } } } as const;

/**
 * Staff's notes on a number: saved (as the staff member's), or cleared with blank. The same text saved again changes
 * nothing, so it still says who wrote it. Answers the notes as they now are.
 */
export async function setCustomerNote(
  db: PrismaClient,
  { phone, note }: CustomerNoteInput,
  staffId: string,
): Promise<{ phone: string; note: CustomerNoteView | null }> {
  if (note === null) {
    await db.customerNote.deleteMany({ where: { phone } });
    return { phone, note: null };
  }
  const current = await db.customerNote.findUnique({ where: { phone }, include: BY });
  if (current?.note === note) return { phone, note: noteView(current) };
  // No relation read in the upsert itself: Prisma then sends one INSERT … ON CONFLICT DO UPDATE, so a save made while
  // a colleague's first notes go in waits for them and follows, rather than colliding with them.
  const [saved, staff] = await Promise.all([
    db.customerNote.upsert({
      where: { phone },
      create: { phone, note, updatedById: staffId },
      update: { note, updatedById: staffId },
    }),
    db.user.findUnique({ where: { id: staffId }, select: { name: true } }),
  ]);
  return { phone, note: noteView({ ...saved, updatedBy: staff }) };
}

/** A note as staff see it. */
export const noteView = (n: {
  note: string;
  updatedAt: Date;
  updatedBy: { name: string } | null;
}): CustomerNoteView => ({
  text: n.note,
  by: n.updatedBy?.name ?? null,
  at: n.updatedAt.toISOString(),
});
