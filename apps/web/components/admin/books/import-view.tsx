'use client';

import type { ImportAction, ImportReport } from '@rp/shared/catalog-import';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { adminSend } from '@/lib/admin-client';
import { importFileProblem, importSummary, readableText } from '@/lib/admin-import';
import { cn } from '@/lib/utils';
import { FormSection, SaveStatus } from '@/components/forms/fields';

const ACTIONS: Record<ImportAction, { label: string; className: string }> = {
  book: { label: 'New book', className: 'text-ok' },
  edition: { label: 'New edition', className: 'text-ok' },
  update: { label: 'Update', className: 'text-ink' },
  unchanged: { label: 'Unchanged', className: 'text-ink-3' },
  error: { label: 'Error', className: 'text-bad' },
};

/**
 * Import from a spreadsheet: choose a CSV file, see what it would do (checked by the API, nothing saved), then import
 * it. A file with errors can't be imported: fix the rows, then choose it again.
 */
export function ImportView() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState<'check' | 'import' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showUnchanged, setShowUnchanged] = useState(false);

  const send = async (csv: string, apply: boolean) => {
    setBusy(apply ? 'import' : 'check');
    setError(null);
    const res = await adminSend<ImportReport>('POST', 'import', { csv, apply });
    setBusy(null);
    if (!res.ok) return setError(res.message);
    setReport(res.data);
  };

  const choose = async (chosen: File) => {
    setReport(null);
    setFile(null);
    // Cleared at once, so choosing the same file again (fixed in the spreadsheet) is a new choice the browser reports.
    if (input.current) input.current.value = '';
    const sizeProblem = importFileProblem(chosen);
    const csv = sizeProblem ? '' : await chosen.text();
    const problem = sizeProblem ?? readableText(csv);
    if (problem) return setError(problem);
    setFile({ name: chosen.name, csv });
    await send(csv, false);
  };

  const changes = report ? report.counts.book + report.counts.edition + report.counts.update : 0;
  const rows = report?.rows.filter((r) => showUnchanged || r.action !== 'unchanged') ?? [];

  return (
    <div className="flex flex-col gap-6">
      <FormSection
        title={report?.applied ? 'Imported' : file ? `Checked: ${file.name}` : 'Choose a file'}
        description={
          report?.applied
            ? 'The changes are saved. The store shows them within a minute.'
            : 'Nothing is saved until you press Import. Choosing a file only checks it.'
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <label
            className={cn(
              buttonVariants({ variant: file ? 'outline' : 'default' }),
              'cursor-pointer has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50',
            )}
          >
            {busy === 'check' ? 'Checking…' : file ? 'Choose another file' : 'Choose a CSV file'}
            <input
              ref={input}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={busy !== null}
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                if (chosen) void choose(chosen);
              }}
            />
          </label>
          {report && !report.applied && file && (
            <Button
              type="button"
              disabled={busy !== null || report.counts.error > 0 || changes === 0}
              onClick={() => void send(file.csv, true)}
            >
              {busy === 'import' ? 'Importing…' : `Import ${changes === 1 ? '1 change' : `${changes} changes`}`}
            </Button>
          )}
          {report?.applied && (
            <Link href="/admin/books" className={buttonVariants({ variant: 'outline' })}>
              Go to books and editions
            </Link>
          )}
        </div>
        <SaveStatus error={error} saved={null} />
        {report && (
          <div className="flex flex-col gap-2" role="status">
            {report.problems.map((p) => (
              <p key={p} className="font-semibold text-bad">
                {p}
              </p>
            ))}
            {report.rows.length > 0 && (
              <p className="font-semibold">
                {report.applied ? 'Saved: ' : 'This file has: '}
                {importSummary(report.counts)}
              </p>
            )}
            {!report.applied && report.counts.error > 0 && (
              <p className="text-sm text-ink-2">
                Fix the rows marked Error in your spreadsheet, save it, and choose it again.
              </p>
            )}
          </div>
        )}
      </FormSection>

      {report && report.rows.length > 0 && (
        <section className="flex flex-col gap-3" aria-label="Rows">
          {report.counts.unchanged > 0 && (
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                className="size-5 accent-ink"
                checked={showUnchanged}
                onChange={(e) => setShowUnchanged(e.target.checked)}
              />
              Show unchanged rows ({report.counts.unchanged})
            </label>
          )}
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-line text-ink-3">
                <tr>
                  <th className="px-4 py-2.5 text-right font-semibold">Line</th>
                  <th className="px-3 py-2.5 font-semibold">What happens</th>
                  <th className="px-3 py-2.5 font-semibold">Book</th>
                  <th className="px-4 py-2.5 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className="border-b border-line align-top last:border-b-0">
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.line}</td>
                    <td className={cn('px-3 py-2.5 font-semibold whitespace-nowrap', ACTIONS[r.action].className)}>
                      {ACTIONS[r.action].label}
                    </td>
                    <td className="px-3 py-2.5 break-words">
                      {r.title ?? '—'}
                      {r.isbn && <span className="block text-ink-3 tabular-nums">{r.isbn}</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      {r.messages.length > 0 && (
                        <ul className="flex flex-col gap-0.5">
                          {r.messages.map((m) => (
                            <li key={m}>{m}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
