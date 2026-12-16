import { formatPKR } from '@rp/shared';
import { SLUG_PATTERN, type WorkDetail } from '@rp/shared/catalog';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Fragment } from 'react';
import { AddToCart } from '@/components/store/add-to-cart';
import { BookCover } from '@/components/store/book-cover';
import { LinkPending } from '@/components/store/link-pending';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { getWork, orNotFound } from '@/lib/api';
import { bookJsonLd, credits, editionDetails, metaDescription, pickEdition, versionLabel } from '@/lib/book';
import { coverUrl } from '@/lib/covers';
import { editionLabel, languageName } from '@/lib/edition';
import type { SearchParams } from '@/lib/listing';
import { authorHref, bookHref, categoryHref } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';
import { stockStatus, type StockTone } from '@/lib/stock';
import { cn } from '@/lib/utils';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };
type Edition = WorkDetail['editions'][number];

const DOT: Record<StockTone, string> = { ok: 'bg-ok', warn: 'bg-warn', pre: 'bg-pre', out: 'bg-faint' };

/**
 * The book and the edition to show (`?edition=`). Memoized, so metadata and page share one call. 404 when unknown;
 * a permanent redirect when staff changed the book's address.
 */
async function load({ params, searchParams }: Props) {
  const { slug } = await params;
  if (slug.length > 200 || !SLUG_PATTERN.test(slug)) notFound();
  const work = await orNotFound(getWork(slug), bookHref);
  const { edition: editionId } = await searchParams;
  const edition = pickEdition(work, typeof editionId === 'string' ? editionId : undefined);
  return { work, edition };
}

const editionHref = (work: WorkDetail, e: Edition) =>
  e.id === work.editions[0]?.id ? bookHref(work.slug) : `${bookHref(work.slug)}?edition=${encodeURIComponent(e.id)}`;

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { work, edition } = await load(props);
  const { authors } = credits(work, edition);
  const by = authors.length > 0 ? ` by ${authors.map((a) => a.name).join(' and ')}` : '';
  const cover = coverUrl(edition.coverPath, process.env.COVERS_BASE_URL);
  return {
    title: `${work.title}${by}`,
    description: metaDescription(
      work.description,
      `${work.title}${by}: ${editionLabel(edition.format, edition.languageCode)}, ${formatPKR(edition.price.pricePaisa)}. Cash on delivery across Pakistan.`,
    ),
    // One page per book: choosing another edition (?edition=) is the same page.
    alternates: { canonical: new URL(bookHref(work.slug), siteUrl()).toString() },
    ...(cover ? { openGraph: { images: [cover] } } : {}),
  };
}

export default async function BookPage(props: Props) {
  const { work, edition } = await load(props);
  const { authors, others } = credits(work, edition);
  const stock = stockStatus(edition.availability);
  const origin = siteUrl();
  const trail = [
    { name: 'Home', path: '/' },
    ...work.breadcrumb.map((c) => ({ name: c.name, path: categoryHref(c.path) })),
    { name: work.title, path: bookHref(work.slug) },
  ];
  const titleUr = edition.titleAsPrintedUr ?? work.titleUr;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(origin, trail)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd(bookJsonLd(origin, work, edition, coverUrl(edition.coverPath, process.env.COVERS_BASE_URL))),
        }}
      />
      <div className="mx-auto max-w-[1280px] px-4 pt-2 lg:px-8 lg:pt-6">
        <Breadcrumbs trail={trail} />

        {/* Phones: cover beside the title, then price and stock across the width, all on the first screen. */}
        <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-x-4 gap-y-4 pt-2 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-x-14 lg:pt-6">
          <div className="lg:row-span-3">
            <BookCover
              slug={work.slug}
              title={work.title}
              titleUr={titleUr}
              author={authors[0]?.name}
              coverPath={edition.coverPath}
              sizes="(min-width: 1024px) 360px, 112px"
              // The page's largest image on desktop: load it at once, ahead of the rest.
              eager
            />
          </div>

          <div className="flex min-w-0 flex-col gap-1.5 lg:gap-2.5">
            <h1 className="font-serif text-2xl leading-tight font-bold tracking-tight text-balance lg:text-[40px]">
              {work.title}
            </h1>
            {titleUr && (
              <p lang="ur" dir="rtl" className="self-start font-urdu text-xl leading-[1.9] text-ink-2 lg:text-2xl">
                {titleUr}
              </p>
            )}
            {authors.length > 0 && (
              <p className="text-[15px] lg:text-lg">
                by{' '}
                {authors.map((a, i) => (
                  <Fragment key={a.slug}>
                    {i > 0 && (i === authors.length - 1 ? ' and ' : ', ')}
                    <Link href={authorHref(a.slug)} className="relative font-bold underline-offset-2 hover:underline">
                      {a.name}
                      <LinkPending />
                    </Link>
                  </Fragment>
                ))}
              </p>
            )}
            {others.map((r) => (
              <p key={r.label} className="text-sm text-ink-3">
                {r.label} {r.people.map((p) => p.name).join(', ')}
              </p>
            ))}
            <p className="mt-1 self-start rounded-md bg-soft px-2 py-1 text-xs font-bold text-ink-2">
              {editionLabel(edition.format, edition.languageCode)}
              {edition.publisher && `, ${edition.publisher.name}`}
            </p>
          </div>

          <div className="col-span-2 flex flex-col gap-2.5 lg:col-span-1 lg:col-start-2">
            <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 tabular-nums">
              <span className="text-[28px] font-extrabold lg:text-[32px]">{formatPKR(edition.price.pricePaisa)}</span>
              {edition.price.wasPaisa != null && (
                <s className="text-base text-faint">
                  <span className="sr-only">was </span>
                  {formatPKR(edition.price.wasPaisa)}
                </s>
              )}
              {edition.price.percentOff != null && (
                <span className="text-[15px] font-bold text-bad">Save {edition.price.percentOff}%</span>
              )}
            </p>
            <p className="flex items-center gap-2 text-[15px]">
              <span aria-hidden className={cn('size-2 shrink-0 rounded-full', DOT[stock.tone])} />
              {stock.label}
            </p>
            {edition.availability.canBuy && <AddToCart editionId={edition.id} title={work.title} />}
            <p className="rounded-[10px] bg-soft px-3.5 py-3 text-sm">
              <strong>Cash on delivery</strong> across Pakistan. We confirm every order by phone or WhatsApp before it
              ships.
            </p>
          </div>

          {work.editions.length > 1 && (
            <section aria-labelledby="editions" className="col-span-2 pt-4 lg:col-span-1 lg:col-start-2">
              <h2 id="editions" className="pb-2 font-serif text-xl font-semibold">
                Editions <span className="font-sans text-[15px] font-semibold text-ink-3">{work.editions.length}</span>
              </h2>
              <ul className="-mx-4 border-y border-line lg:mx-0 lg:rounded-xl lg:border">
                {work.editions.map((e) => {
                  const current = e.id === edition.id;
                  const s = stockStatus(e.availability);
                  return (
                    <li key={e.id} className="border-b border-line last:border-b-0">
                      <Link
                        href={editionHref(work, e)}
                        scroll={false}
                        replace
                        aria-current={current ? 'true' : undefined}
                        className={cn(
                          'relative flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-soft',
                          current && 'bg-accent hover:bg-accent',
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{editionLabel(e.format, e.languageCode)}</span>
                          <span className="flex items-center gap-1.5 text-[13px] text-ink-3">
                            {e.publisher && <span className="truncate">{e.publisher.name}</span>}
                            {e.publisher && <span aria-hidden>·</span>}
                            <span aria-hidden className={cn('size-[7px] shrink-0 rounded-full', DOT[s.tone])} />
                            <span className="shrink-0">{s.label}</span>
                          </span>
                        </span>
                        <span className="shrink-0 font-bold tabular-nums">{formatPKR(e.price.pricePaisa)}</span>
                        {current && <span className="sr-only">, shown</span>}
                        <LinkPending />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <div className="mt-10 grid gap-10 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:gap-14">
          <div className="flex min-w-0 flex-col gap-8">
            {work.description && (
              <section aria-labelledby="about">
                <h2 id="about" className="pb-2 font-serif text-xl font-semibold lg:text-2xl">
                  About this book
                </h2>
                <div className="flex max-w-[68ch] flex-col gap-3 text-base leading-relaxed text-ink-2">
                  {work.description.split(/\n{2,}/).map((para, i) => (
                    <p key={i} className="whitespace-pre-line">
                      {para}
                    </p>
                  ))}
                </div>
              </section>
            )}

            {(work.original || work.translations.length > 0) && (
              <section aria-labelledby="versions">
                <h2 id="versions" className="pb-2 font-serif text-xl font-semibold lg:text-2xl">
                  Other versions
                </h2>
                <ul className="flex flex-col gap-1">
                  {work.original && (
                    <li>
                      <Link
                        href={bookHref(work.original.slug)}
                        className="relative inline-flex min-h-11 items-center gap-2 hover:underline"
                      >
                        <span className="font-semibold">{work.original.title}</span>
                        {work.original.originalLanguage && (
                          <span className="text-ink-3">(original, {languageName(work.original.originalLanguage)})</span>
                        )}
                        <LinkPending />
                      </Link>
                    </li>
                  )}
                  {work.translations.map((t) => (
                    <li key={t.slug}>
                      <Link
                        href={bookHref(t.slug)}
                        className="relative inline-flex min-h-11 flex-wrap items-center gap-x-2 hover:underline"
                      >
                        <span className="font-semibold">{t.title}</span>
                        {t.titleUr && (
                          <span lang="ur" dir="rtl" className="font-urdu text-ink-2">
                            {t.titleUr}
                          </span>
                        )}
                        <span className="text-ink-3">
                          {versionLabel(t)}
                          {t.editions[0] && `, ${formatPKR(t.editions[0].price.pricePaisa)}`}
                        </span>
                        <LinkPending />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {work.series.length > 0 && (
              <section aria-labelledby="series">
                <h2 id="series" className="pb-2 font-serif text-xl font-semibold lg:text-2xl">
                  Series
                </h2>
                <ul className="flex flex-col gap-1 text-base">
                  {work.series.map((s) => (
                    <li key={s.slug}>
                      Book {s.position} of <strong>{s.name}</strong>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside aria-labelledby="details" className="flex flex-col gap-6">
            <section>
              <h2 id="details" className="pb-2 font-serif text-xl font-semibold lg:text-2xl">
                Details
              </h2>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 rounded-xl border border-line bg-surface p-4 text-[15px]">
                {editionDetails(edition).map(([label, value]) => (
                  <Fragment key={label}>
                    <dt className="text-ink-3">{label}</dt>
                    <dd className="text-right font-semibold [overflow-wrap:anywhere] tabular-nums">{value}</dd>
                  </Fragment>
                ))}
              </dl>
            </section>
            {work.categories.length > 0 && (
              <section aria-labelledby="categories">
                <h2 id="categories" className="pb-2 text-[15px] font-bold">
                  Categories
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {work.categories.map((c) => (
                    <li key={c.path}>
                      <Link
                        href={categoryHref(c.path)}
                        className="relative inline-flex min-h-10 items-center rounded-full border border-input bg-surface px-3.5 text-sm font-semibold hover:bg-soft"
                      >
                        {c.name}
                        <LinkPending />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      </div>
    </>
  );
}
