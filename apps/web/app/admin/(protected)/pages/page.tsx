import { helpPageOf } from '@rp/shared/content';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { StaffHelpPage } from '@/components/admin/content/help-page-editor';
import { adminGet } from '@/lib/admin-session';

export const metadata: Metadata = { title: 'Help pages' };

const GROUP = { help: 'Help', about: 'About us', legal: 'Policies' } as const;
const updated = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Karachi',
});

/** The help and policy pages the store has a place for: which are written, and which shoppers can see. */
export default async function HelpPagesPage() {
  const { pages } = await adminGet<{ pages: StaffHelpPage[] }>('v1/admin/pages');
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="font-serif text-3xl font-bold">Help pages</h1>
        <p className="text-ink-2">
          Each page is linked from the store’s footer once it is published. Write returns, privacy and terms from the
          policies you have agreed; until then the store doesn’t mention them.
        </p>
      </div>
      <ul className="flex max-w-3xl flex-col divide-y divide-line rounded-xl border border-line bg-surface">
        {pages.map((p) => (
          <li key={p.slug}>
            <Link
              href={`/admin/pages/${p.slug}`}
              className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-soft"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{p.title}</span>
                <span className="text-[13px] text-ink-3">
                  {GROUP[helpPageOf(p.slug)?.group ?? 'help']}
                  {p.updatedAt ? ` · saved ${updated.format(new Date(p.updatedAt))}` : ' · not written yet'}
                </span>
              </span>
              <span
                className={
                  p.isPublished
                    ? 'rounded-md bg-ok-soft px-2 py-0.5 text-xs font-bold text-ok-ink'
                    : 'rounded-md bg-soft px-2 py-0.5 text-xs font-bold text-ink-2'
                }
              >
                {p.isPublished ? 'Published' : 'Not published'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
