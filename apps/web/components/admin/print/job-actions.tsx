'use client';

import { formatPKR, paisaToRupees } from '@rp/shared';
import { PRINT_MOVES, PRINT_STATUS_LABELS, type AdminPrintJob, type PrintStatus } from '@rp/shared/print';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormSection, SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { useUnsavedWarning } from '@/components/forms/form-guard';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { jobUpdate } from '@/lib/admin-print';

/** What staff call each move (the customer sees PRINT_STATUS_LABELS). */
const MOVE: Record<PrintStatus, string> = {
  RECEIVED: 'Files received again',
  NEEDS_FIX: 'Ask for a new file',
  AWAITING_PAYMENT: 'Send for payment',
  PRINTING: 'Paid: start printing',
  SHIPPED: 'Mark shipped',
  DELIVERED: 'Mark delivered',
  CANCELLED: 'Cancel the job',
};

/** Moves the job on, with the final price and the message the customer reads on the job's page. */
export function JobActions({ job }: { job: AdminPrintJob }) {
  const router = useRouter();
  // Blank until staff set it: the calculator's quote is shown as a hint, never saved as final by itself.
  const [price, setPrice] = useState(job.finalPaisa != null ? paisaToRupees(job.finalPaisa) : '');
  const [message, setMessage] = useState(job.message ?? '');
  const [staffNote, setStaffNote] = useState(job.staffNote ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  useUnsavedWarning((message !== (job.message ?? '') || staffNote !== (job.staffNote ?? '')) && !pending);

  const send = async (status: PrintStatus) => {
    if (status === 'CANCELLED' && !window.confirm(`Cancel ${job.title}? The customer sees it cancelled.`)) return;
    const update = jobUpdate(job, status, { price, message, staffNote });
    if (!update.ok) {
      setErrors(update.errors);
      document.getElementById('finalPaisa')?.focus();
      return;
    }
    setPending(true);
    setError(null);
    const res = await adminApi('PATCH', `print/jobs/${job.id}`, update.body);
    setPending(false);
    if (!res.ok) {
      setErrors(res.errors);
      return setError(res.message);
    }
    setErrors({});
    setSaved(status === job.status ? 'Saved.' : `Moved to ${PRINT_STATUS_LABELS[status].toLowerCase()}.`);
    router.refresh();
  };

  return (
    <FormSection title="Next step" description={`Now: ${PRINT_STATUS_LABELS[job.status]}.`}>
      <TextField
        id="finalPaisa"
        label="Final price (Rs)"
        hint={`With delivery. The calculator said ${formatPKR(job.quotedPaisa)}. Needed to ask for payment.`}
        inputMode="decimal"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        error={errors.finalPaisa}
        disabled={job.status !== 'RECEIVED' && job.status !== 'NEEDS_FIX'}
        className="max-w-60"
      />
      <TextArea
        id="message"
        label="Message for the customer"
        hint="Shown on their job page: what to fix, or the courier and tracking number. A move clears it unless you write a new one."
        rows={3}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        error={errors.message}
        maxLength={1000}
      />
      <TextArea
        id="staffNote"
        label="Note for staff"
        rows={2}
        value={staffNote}
        onChange={(e) => setStaffNote(e.target.value)}
        maxLength={2000}
      />
      <div className="flex flex-wrap items-center gap-2">
        {PRINT_MOVES[job.status].map((s) => (
          <Button
            key={s}
            type="button"
            variant={
              s === 'CANCELLED' ? 'link' : s === PRINT_MOVES[job.status][0] && s !== 'NEEDS_FIX' ? 'default' : 'outline'
            }
            disabled={pending}
            onClick={() => send(s)}
          >
            {MOVE[s]}
          </Button>
        ))}
        <Button type="button" variant="ghost" disabled={pending} onClick={() => send(job.status)}>
          Save notes
        </Button>
        <SaveStatus error={error} saved={saved} />
      </div>
    </FormSection>
  );
}
