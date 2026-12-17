import { formatPKR, formatPakistaniMobile } from '@rp/shared';
import {
  BINDINGS,
  FINISHES,
  INTERIORS,
  PAPERS,
  PRINT_SIZES,
  printJobLabel,
  type AdminPrintJob,
} from '@rp/shared/print';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment } from 'react';
import { JobActions } from '@/components/admin/print/job-actions';
import { orderTime } from '@/lib/admin-orders';
import { adminGet } from '@/lib/admin-session';
import { orNotFound } from '@/lib/api';
import { whatsappHref } from '@/lib/store';

export const metadata: Metadata = { title: 'Print job' };

const label = (list: readonly { value: string; label: string }[], v: string) =>
  list.find((o) => o.value === v)?.label ?? v;

export default async function PrintJobAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = await orNotFound(adminGet<AdminPrintJob>(`v1/admin/print/jobs/${encodeURIComponent(id)}`));
  const s = job.spec;
  const rows: [string, string][] = [
    ['Book', `${label(PRINT_SIZES, s.size)}, ${label(BINDINGS, s.binding).toLowerCase()}, ${s.pages} pages`],
    ['Inside', `${label(INTERIORS, s.interior)}, ${label(PAPERS, s.paper)}`],
    ['Cover', label(FINISHES, s.finish)],
    ['Copies', String(s.copies)],
    ['Calculator price', formatPKR(job.quotedPaisa)],
    ['Final price', job.finalPaisa != null ? formatPKR(job.finalPaisa) : 'Not set yet'],
    ['Paid', job.paidAt ? orderTime(job.paidAt) : 'Not yet'],
    ['Sent', orderTime(job.createdAt)],
  ];
  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Breadcrumb" className="text-sm text-ink-3">
        <Link href="/admin/print" className="hover:underline">
          Print jobs
        </Link>
      </nav>
      <h1 className="font-serif text-[28px] font-bold">
        {printJobLabel(job.number)} · {job.title}
      </h1>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <section className="rounded-xl border border-line bg-surface p-5">
            <h2 className="pb-3 font-sans text-base font-bold">Job details</h2>
            <dl className="grid grid-cols-[140px_minmax(0,1fr)] gap-y-2 text-sm">
              {rows.map(([k, v]) => (
                <Fragment key={k}>
                  <dt className="text-ink-3">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </Fragment>
              ))}
            </dl>
          </section>
          <section className="rounded-xl border border-line bg-surface p-5">
            <h2 className="pb-3 font-sans text-base font-bold">Files</h2>
            <ul className="flex flex-col gap-2 text-sm">
              {(['interior', 'cover'] as const).map((k) => (
                <li key={k} className="flex items-center justify-between gap-3">
                  <span>{k === 'interior' ? 'Inside pages' : 'Cover'}</span>
                  {job.fileLinks[k] ? (
                    <a
                      href={job.fileLinks[k]!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold underline"
                    >
                      Download<span className="sr-only"> {k === 'interior' ? 'inside pages' : 'cover'}</span>
                    </a>
                  ) : (
                    <span className="text-ink-3">{job.files[k] ? 'Sent (storage not reachable)' : 'Not sent yet'}</span>
                  )}
                </li>
              ))}
            </ul>
            <p className="pt-2 text-xs text-ink-3">Links last 15 minutes. Reload the page for new ones.</p>
          </section>
          <section className="rounded-xl border border-line bg-surface p-5 text-sm">
            <h2 className="pb-3 font-sans text-base font-bold">Customer</h2>
            <p className="font-semibold">{job.customerName}</p>
            <p>
              <a
                href={whatsappHref(
                  job.phone,
                  `Hi ${job.customerName.split(' ')[0]}, this is Readers Planet about your print job ${printJobLabel(job.number)}: `,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-whatsapp underline"
              >
                WhatsApp {formatPakistaniMobile(job.phone)}
              </a>
              {job.email && <> · {job.email}</>}
            </p>
            <p className="text-ink-2">
              {job.address.line1}, {job.address.area}, {job.address.city}
            </p>
            {job.note && (
              <p className="mt-2 rounded-lg bg-soft px-3 py-2 break-words whitespace-pre-line">{job.note}</p>
            )}
          </section>
        </div>
        <JobActions key={job.updatedAt} job={job} />
      </div>
    </div>
  );
}
