import { formatPKR } from '@rp/shared';
import { PRINT_STATUS_LABELS, type PrintStatus } from '@rp/shared/print';
import type { BadgeTone } from './account';

// The account's print jobs (server-rendered: @rp/shared/print brings zod, kept out of the pages' scripts).

const TONE: Record<PrintStatus, BadgeTone> = {
  RECEIVED: 'info',
  NEEDS_FIX: 'bad',
  AWAITING_PAYMENT: 'warn',
  PRINTING: 'info',
  SHIPPED: 'info',
  DELIVERED: 'ok',
  CANCELLED: 'neutral',
};

/** Where a print job has got to, in the customer's words: red when a file needs them, amber when it's theirs to pay. */
export const printJobBadge = (status: PrintStatus): { label: string; tone: BadgeTone } => ({
  label: PRINT_STATUS_LABELS[status],
  tone: TONE[status],
});

/** `Price Rs 600` once staff set it from the checked files; `Quote Rs 5,040` (the calculator's) before. */
export const printJobPrice = (job: { pricePaisa: number; priceFinal: boolean }) =>
  `${job.priceFinal ? 'Price' : 'Quote'} ${formatPKR(job.pricePaisa)}`;

/** What the job's link offers next: a new file when one needs fixing, how to pay once priced, else the job itself. */
export const printJobAction = (status: PrintStatus) =>
  status === 'NEEDS_FIX' ? 'Send a new file' : status === 'AWAITING_PAYMENT' ? 'See how to pay' : 'See this job';
