import { formatPakistaniMobile } from '@rp/shared';
import { HELP_PAGES, helpPageOf } from '@rp/shared/content';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { HelpBody } from '@/components/store/help-body';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { getHelpPage, getStoreContent, orNotFound } from '@/lib/api';
import { helpHref } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';
import { storeConfig } from '@/lib/store';
import { cn } from '@/lib/utils';

type Props = { params: Promise<{ slug: string }> };

const GROUPS = [
  ['help', 'Help'],
  ['about', 'About us'],
  ['legal', 'Policies'],
] as const;

const updated = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Karachi',
});

/** A page the store has a place for, or the 404 page (any other address, however long, never reaches the API). */
async function load(params: Props['params']) {
  const { slug } = await params;
  if (!helpPageOf(slug)) notFound();
  return orNotFound(getHelpPage(slug));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await load(params);
  return { title: page.title, alternates: { canonical: new URL(helpHref(page.slug), siteUrl()).toString() } };
}

/**
 * A help or policy page staff wrote and published in the admin (design: InfoTerms.dc.html): the other pages beside it
 * on desktop, then how to ask about it.
 */
export default async function HelpPage({ params }: Props) {
  const [page, { settings, pages }] = await Promise.all([load(params), getStoreContent()]);
  const { whatsapp } = storeConfig();
  const published = new Map(pages.map((p) => [p.slug, p.title]));
  const trail = [
    { name: 'Home', path: '/' },
    { name: page.title, path: helpHref(page.slug) },
  ];
  const groups = GROUPS.map(([group, title]) => ({
    title,
    links: [
      ...HELP_PAGES.filter((p) => p.group === group && published.has(p.slug)).map((p) => ({
        label: published.get(p.slug)!,
        href: helpHref(p.slug),
      })),
      ...(group === 'help'
        ? [
            { label: 'Delivery and charges', href: '/delivery' },
            { label: 'Track your order', href: '/track' },
          ]
        : []),
    ],
  })).filter((g) => g.links.length > 0);
  const contact = published.has('contact') && page.slug !== 'contact';

  return (
    <div className="mx-auto flex max-w-[1280px] flex-wrap items-start gap-12 px-4 pt-4 pb-12 lg:px-8 lg:pt-8 lg:pb-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(siteUrl(), trail)) }}
      />
      <nav aria-label="Help and policies" className="hidden max-w-[260px] flex-[1_1_230px] flex-col gap-[18px] lg:flex">
        {groups.map((g) => (
          <div key={g.title} className="flex flex-col gap-0.5">
            <span className="px-3 pb-1 text-[13px] font-bold text-ink-3">{g.title}</span>
            {g.links.map((l) => {
              const current = l.href === helpHref(page.slug);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={current ? 'page' : undefined}
                  className={cn(
                    'rounded-lg px-3 py-2 text-[15px] hover:bg-soft',
                    current && 'bg-soft font-bold shadow-[inset_3px_0_0_var(--color-marigold)]',
                  )}
                >
                  {l.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <article className="flex max-w-[760px] min-w-0 flex-[999_1_640px] flex-col gap-[22px]">
        <div className="flex flex-col gap-1.5">
          <Breadcrumbs trail={trail} />
          <h1 className="font-serif text-[30px] leading-[1.15] font-bold lg:text-[40px]">{page.title}</h1>
          <p className="text-sm text-ink-3">Last updated {updated.format(new Date(page.updatedAt))}</p>
        </div>
        <HelpBody body={page.body} />
        {(whatsapp || settings.supportEmail || contact) && (
          <aside className="mt-2 flex flex-wrap items-center justify-between gap-3.5 rounded-xl border border-line bg-surface p-[22px]">
            <p className="flex flex-col">
              <strong>Questions about this?</strong>
              {(whatsapp || settings.supportEmail) && (
                <span className="text-[15px] text-ink-2">
                  {[
                    whatsapp && `WhatsApp ${formatPakistaniMobile(whatsapp)}`,
                    settings.supportEmail && `${whatsapp ? 'email' : 'Email'} ${settings.supportEmail}`,
                  ]
                    .filter(Boolean)
                    .join(' or ')}
                  {settings.supportHours && `, ${settings.supportHours}`}
                </span>
              )}
            </p>
            {contact && (
              <Link
                href={helpHref('contact')}
                className="inline-flex h-[46px] items-center rounded-lg border-[1.5px] border-ink px-[18px] font-semibold hover:bg-ink hover:text-paper"
              >
                Contact us
              </Link>
            )}
          </aside>
        )}
      </article>
    </div>
  );
}
