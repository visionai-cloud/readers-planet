import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { PrismaClient } from '@rp/db';
import type { AccountPrintJob } from '@rp/shared/account';
import {
  PRINT_BOARD_COLUMN_MAX,
  PRINT_BOARD_STAGES,
  PRINT_MOVES,
  printPrice,
  printRatesSchema,
  type AdminPrintJob,
  type CustomerPrintJob,
  type PrintBoard,
  type PrintJobRequest,
  type PrintOffer,
  type PrintRates,
  type PrintSpec,
  type PrintStatus,
  type StaffPrintJobCard,
} from '@rp/shared/print';
import { countAttempt } from '../attempts';
import { imageKind } from '../catalog/covers';
import { ApiProblem } from '../errors';
import { contentHash, fileExtension, type PrintFileStore } from '../storage';

// Print on demand: the rates staff set, a customer's job (asked for from the calculator, files sent after), and
// staff moving it from file check to delivery. A job's link (number + secret) is the customer's only way in.

const HOUR = 60 * 60 * 1000;
const JOBS_PER_PHONE_HOUR = 5;
const JOBS_PER_ADDRESS_HOUR = 20;
const FILES_PER_JOB_HOUR = 20;
export const MAX_INTERIOR_BYTES = 50 * 1024 * 1024;
export const MAX_COVER_BYTES = 20 * 1024 * 1024;

const NOT_FOUND = () => new ApiProblem(404, 'NOT_FOUND', 'Print job not found');
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const linkToken = (secret: string, requestId: string) =>
  createHmac('sha256', secret).update(`print-link:${requestId}`).digest('base64url').slice(0, 32);

async function settings(db: PrismaClient) {
  const row = await db.printSettings.findUnique({ where: { id: 1 } });
  const rates = printRatesSchema.safeParse(row?.rates);
  return { isOpen: !!row?.isOpen && rates.success, rates: rates.success ? rates.data : null };
}

/** What the store offers: closed (no rates shown) until staff set the rates and open it. */
export async function printOffer(db: PrismaClient): Promise<PrintOffer> {
  const s = await settings(db);
  return { open: s.isOpen, rates: s.isOpen ? s.rates : null };
}

export const printSettingsForStaff = settings;

export async function savePrintSettings(db: PrismaClient, input: { isOpen: boolean; rates: PrintRates | null }) {
  if (input.isOpen && !input.rates) {
    throw new ApiProblem(400, 'RATES_REQUIRED', 'Set the rates before opening print on demand.');
  }
  const data = { isOpen: input.isOpen, rates: input.rates ?? undefined };
  await db.printSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  return settings(db);
}

/**
 * A customer's job, priced on the server with the current rates. The same form sent twice (its requestId) gives the
 * same job. A few an hour per phone and per address, so the form can't be used to flood staff.
 */
export async function createPrintJob(
  db: PrismaClient,
  req: PrintJobRequest,
  secret: string,
  clientIp: string,
  /** The signed-in customer sending it: it shows in their account. */
  userId: string | null = null,
) {
  const token = linkToken(secret, req.requestId);
  const existing = await db.printJob.findUnique({ where: { requestId: req.requestId }, select: { number: true } });
  if (existing) return { number: existing.number, token };

  const { isOpen, rates } = await settings(db);
  if (!isOpen || !rates) throw new ApiProblem(409, 'PRINT_CLOSED', 'Print on demand isn’t open yet.');
  const { requestId, title, customerName, phone, email, city, area, line1, note, ...spec } = req;
  const price = printPrice(rates, spec);
  if (!price.ok) {
    throw new ApiProblem(400, 'VALIDATION', price.message, [{ path: `body.${price.field}`, message: price.message }]);
  }
  const [byPhone, byAddress] = await Promise.all([
    countAttempt(db, `print:phone:${phone}`, HOUR),
    countAttempt(db, `print:ip:${clientIp}`, HOUR),
  ]);
  if (byPhone > JOBS_PER_PHONE_HOUR || byAddress > JOBS_PER_ADDRESS_HOUR) {
    throw new ApiProblem(
      429,
      'TOO_MANY_REQUESTS',
      'Several print jobs have come from you in the last hour. Message us on WhatsApp and we’ll help.',
    );
  }
  const job = await db.printJob.create({
    data: {
      requestId,
      accessTokenHash: sha256(token),
      title,
      customerName,
      phone,
      email,
      city,
      area,
      line1,
      note,
      ...spec,
      quotedPaisa: price.totalPaisa,
      clientIp,
      userId,
    },
    select: { number: true },
  });
  return { number: job.number, token };
}

/** The print jobs a customer sent while signed in, newest first, each with its link (made again from its form's id). */
export async function accountPrintJobs(db: PrismaClient, userId: string, secret: string): Promise<AccountPrintJob[]> {
  const jobs = await db.printJob.findMany({
    where: { userId },
    orderBy: { number: 'desc' },
    take: 100,
    select: {
      number: true,
      requestId: true,
      title: true,
      status: true,
      copies: true,
      quotedPaisa: true,
      finalPaisa: true,
      createdAt: true,
    },
  });
  return jobs.map((j) => ({
    number: j.number,
    token: linkToken(secret, j.requestId),
    title: j.title,
    status: j.status,
    copies: j.copies,
    pricePaisa: j.finalPaisa ?? j.quotedPaisa,
    priceFinal: j.finalPaisa != null,
    createdAt: j.createdAt.toISOString(),
  }));
}

/** The job a link opens, or null (wrong number or secret). */
export async function printJobByLink(db: PrismaClient, number: number, token: string) {
  const job = await db.printJob.findUnique({ where: { number }, select: { id: true, accessTokenHash: true } });
  if (!job) return null;
  const given = Buffer.from(sha256(token), 'hex');
  return timingSafeEqual(given, Buffer.from(job.accessTokenHash, 'hex')) ? job.id : null;
}

type JobRow = NonNullable<Awaited<ReturnType<PrismaClient['printJob']['findUnique']>>>;

const specOf = (j: JobRow): PrintSpec => ({
  pages: j.pages,
  size: j.size as PrintSpec['size'],
  binding: j.binding as PrintSpec['binding'],
  interior: j.interior as PrintSpec['interior'],
  paper: j.paper as PrintSpec['paper'],
  finish: j.finish as PrintSpec['finish'],
  copies: j.copies,
});

const customerView = (j: JobRow): CustomerPrintJob => ({
  number: j.number,
  title: j.title,
  status: j.status,
  spec: specOf(j),
  quotedPaisa: j.quotedPaisa,
  finalPaisa: j.finalPaisa,
  message: j.message,
  files: { interior: !!j.interiorPath, cover: !!j.coverPath },
  createdAt: j.createdAt.toISOString(),
  city: j.city,
});

export async function customerPrintJob(db: PrismaClient, id: string): Promise<CustomerPrintJob> {
  return customerView(await db.printJob.findUniqueOrThrow({ where: { id } }));
}

/**
 * A file for the job: the inside pages as one PDF, or the cover (PDF or image). Taken while the files can still
 * change (sent, or asked to fix); a fixed file sends the job back to be checked.
 */
export async function takePrintFile(
  db: PrismaClient,
  store: PrintFileStore,
  id: string,
  kind: 'interior' | 'cover',
  file: Buffer | null,
) {
  const isPdf = !!file && file.toString('latin1', 0, 5) === '%PDF-';
  const type = !file ? null : isPdf ? 'pdf' : kind === 'cover' ? imageKind(file) : null;
  if (!file || !type || (type !== 'pdf' && type !== 'jpeg' && type !== 'png')) {
    throw new ApiProblem(
      400,
      'NOT_A_PRINT_FILE',
      kind === 'interior' ? 'Send the inside pages as one PDF.' : 'Send the cover as a PDF, JPEG or PNG.',
    );
  }
  if ((await countAttempt(db, `print:files:${id}`, HOUR)) > FILES_PER_JOB_HOUR) {
    throw new ApiProblem(429, 'TOO_MANY_ATTEMPTS', 'Many files have been sent for this job in the last hour.');
  }
  const job = await db.printJob.findUniqueOrThrow({ where: { id }, select: { number: true, status: true } });
  if (job.status !== 'RECEIVED' && job.status !== 'NEEDS_FIX') {
    throw new ApiProblem(409, 'PRINT_JOB_CHANGED', 'This job’s files are checked already. Message us to change them.');
  }
  const path = `jobs/${job.number}/${kind}-${contentHash(file)}.${fileExtension(type)}`;
  await store.put(path, file, type === 'pdf' ? 'application/pdf' : `image/${type}`);
  const moved = await db.printJob.updateMany({
    where: { id, status: { in: ['RECEIVED', 'NEEDS_FIX'] } },
    data: {
      [kind === 'interior' ? 'interiorPath' : 'coverPath']: path,
      status: 'RECEIVED',
      // A file sent to fix what staff asked about: the request no longer applies.
      ...(job.status === 'NEEDS_FIX' ? { message: null } : {}),
    },
  });
  if (!moved.count) {
    throw new ApiProblem(409, 'PRINT_JOB_CHANGED', 'This job’s files are checked already. Message us to change them.');
  }
  return customerPrintJob(db, id);
}

/** A job as staff's board and lists show it. */
const card = (j: JobRow): StaffPrintJobCard => ({
  id: j.id,
  ...customerView(j),
  customerName: j.customerName,
  phone: j.phone,
  paidAt: j.paidAt?.toISOString() ?? null,
  updatedAt: j.updatedAt.toISOString(),
});

/** How many jobs are in each stage. */
async function printCounts(db: PrismaClient) {
  const grouped = await db.printJob.groupBy({ by: ['status'], _count: true });
  const counts = Object.fromEntries(Object.keys(PRINT_MOVES).map((s) => [s, 0])) as Record<PrintStatus, number>;
  for (const g of grouped) counts[g.status] = g._count;
  return counts;
}

/** Jobs for staff, newest first (100 at most), and how many are at each stage. */
export async function printJobsForStaff(db: PrismaClient, status?: PrintStatus) {
  const [rows, counts] = await Promise.all([
    db.printJob.findMany({ where: status ? { status } : {}, orderBy: { createdAt: 'desc' }, take: 100 }),
    printCounts(db),
  ]);
  return { items: rows.map(card), counts };
}

/** The jobs still being worked, by stage, oldest first (design: admin/print-jobs.html). */
export async function printBoard(db: PrismaClient): Promise<PrintBoard> {
  const [columns, counts] = await Promise.all([
    Promise.all(
      PRINT_BOARD_STAGES.map((status) =>
        db.printJob.findMany({
          where: { status },
          orderBy: [{ createdAt: 'asc' }, { number: 'asc' }],
          take: PRINT_BOARD_COLUMN_MAX,
        }),
      ),
    ),
    printCounts(db),
  ]);
  return {
    columns: Object.fromEntries(PRINT_BOARD_STAGES.map((s, i) => [s, columns[i]!.map(card)])) as PrintBoard['columns'],
    counts,
  };
}

async function signed(store: PrintFileStore, path: string | null) {
  if (!path) return null;
  try {
    return await store.signedUrl(path, 15 * 60);
  } catch {
    return null;
  }
}

export async function printJobForStaff(db: PrismaClient, store: PrintFileStore, id: string): Promise<AdminPrintJob> {
  const j = await db.printJob.findUnique({ where: { id } });
  if (!j) throw NOT_FOUND();
  const [interior, cover] = await Promise.all([signed(store, j.interiorPath), signed(store, j.coverPath)]);
  return {
    ...customerView(j),
    id: j.id,
    customerName: j.customerName,
    phone: j.phone,
    email: j.email,
    address: { city: j.city, area: j.area, line1: j.line1 },
    note: j.note,
    staffNote: j.staffNote,
    paidAt: j.paidAt?.toISOString() ?? null,
    updatedAt: j.updatedAt.toISOString(),
    fileLinks: { interior, cover },
  };
}

/**
 * Staff move a job on (PRINT_MOVES), or just change its notes (the same status). Asking for payment needs the final
 * price; moving to printing records the payment. One conditional update: two staff can't both move it.
 */
export async function updatePrintJob(
  db: PrismaClient,
  store: PrintFileStore,
  id: string,
  change: { status: PrintStatus; finalPaisa?: number | null; message: string | null; staffNote: string | null },
) {
  const job = await db.printJob.findUnique({ where: { id }, select: { status: true, finalPaisa: true } });
  if (!job) throw NOT_FOUND();
  if (change.status !== job.status && !PRINT_MOVES[job.status].includes(change.status)) {
    throw new ApiProblem(409, 'PRINT_JOB_CHANGED', 'A job can’t move to that stage from where it is.');
  }
  const finalPaisa = change.finalPaisa ?? job.finalPaisa;
  if (change.status === 'AWAITING_PAYMENT' && finalPaisa == null) {
    throw new ApiProblem(400, 'VALIDATION', 'Set the final price before asking for payment.', [
      { path: 'body.finalPaisa', message: 'Set the final price before asking for payment' },
    ]);
  }
  if (change.status === 'NEEDS_FIX' && !change.message) {
    throw new ApiProblem(400, 'VALIDATION', 'Tell the customer what to fix.', [
      { path: 'body.message', message: 'Tell the customer what to fix' },
    ]);
  }
  const moved = await db.printJob.updateMany({
    where: { id, status: job.status },
    data: {
      status: change.status,
      finalPaisa,
      message: change.message,
      staffNote: change.staffNote,
      ...(change.status === 'PRINTING' && job.status !== 'PRINTING' ? { paidAt: new Date() } : {}),
    },
  });
  if (!moved.count) throw new ApiProblem(409, 'PRINT_JOB_CHANGED', 'This job changed since you opened it. Reload it.');
  return printJobForStaff(db, store, id);
}
