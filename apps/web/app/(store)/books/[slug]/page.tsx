import { formatPKR } from '@rp/shared';
import { SLUG_PATTERN } from '@rp/shared/catalog';
import { goodreadsLink, ratingLabel } from '@rp/shared/content';
import { ExternalLinkIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthorAvatar } from '@/components/store/author-avatar';
import { notFound } from 'next/navigation';
import { Fragment } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { AlertButton } from '@/components/store/alerts/alert-button';
import { BackBar } from '@/components/store/book/back-bar';
import { BuyBox } from '@/components/store/book/buy-box';
import { LookInside, LookInsideCoverLink, LookInsideLinks } from '@/components/store/book/look-inside';
import { DeliveryBox } from '@/components/store/book/delivery-box';
import { ReadMore } from '@/components/store/book/read-more';
import { LinkPending } from '@/components/store/link-pending';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { Shelf } from '@/components/store/shelf';
import { WhatsAppGlyph } from '@/components/store/whatsapp-glyph';
import { WhatsAppTopic } from '@/components/store/whatsapp-topic';
import { togetherPicks } from '@/lib/also-bought';
import {
  getAlsoBought,
  getContributor,
  getDeliveryZones,
  getStoreContent,
  getWork,
  getWorkReviews,
  getWorks,
  optional,
  orNotFound,
} from '@/lib/api';
import { ReviewsSection } from '@/components/store/reviews/reviews-section';
import {
  bookJsonLd,
  credits,
  editionChoices,
  editionDetails,
  editionRows,
  metaDescription,
  pickEdition,
  type Choice,
  type EditionRow,
} from '@/lib/book';
import { coverUrl } from '@/lib/covers';
import { freeDelivery } from '@/lib/delivery';
import { editionLabel, languageName } from '@/lib/edition';
import type { SearchParams } from '@/lib/listing';
import { lookInsideOf } from '@/lib/look-inside';
import { authorHref, bookHref, booksHref, categoryHref, helpHref } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';
import { stockStatus, STOCK_DOT } from '@/lib/stock';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';
import { cn } from '@/lib/utils';
import { WishlistButton } from '@/components/store/wishlist-button';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

const DOT = STOCK_DOT;
const SHELF_SIZE = 7;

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

/** Five stars, filled to the nearest whole one (the number beside them is exact). */
const stars = (hundredths: number) => {
  const full = Math.round(hundredths / 100);
  return '★'.repeat(full) + '☆'.repeat(5 - full);
};

/**
 * A book (design: m-product.html on phones, Product.dc.html on desktop): cover, title and Goodreads rating; the
 * edition's price, stock and buying controls; delivery for the shopper's city; every edition and translation; the
 * description, details and author; and shelves of more books.
 */
export default async function BookPage(props: Props) {
  const { work, edition } = await load(props);
  const { authors, others } = credits(work, edition);
  const author = authors[0];
  const primary = work.breadcrumb.at(-1);
  const [zones, content, profile, byAuthor, inCategory, reviews, bought] = await Promise.all([
    optional(getDeliveryZones(), 'delivery charges'),
    getStoreContent(),
    author ? optional(getContributor(author.slug), 'the author') : null,
    author
      ? optional(getWorks({ author: author.slug, pageSize: SHELF_SIZE, facets: false }), `more by ${author.name}`)
      : null,
    primary
      ? optional(
          getWorks({ category: primary.path, sort: 'bestselling', pageSize: SHELF_SIZE + 1, facets: false }),
          `more in ${primary.name}`,
        )
      : null,
    optional(getWorkReviews(work.slug), 'the reviews'),
    optional(getAlsoBought(work.slug), 'books bought with this one'),
  ]);
  const stock = stockStatus(edition.availability);
  const origin = siteUrl();
  const trail = [
    { name: 'Home', path: '/' },
    ...work.breadcrumb.map((c) => ({ name: c.name, path: categoryHref(c.path) })),
    { name: work.title, path: bookHref(work.slug) },
  ];
  const titleUr = edition.titleAsPrintedUr ?? work.titleUr;
  const label = editionLabel(edition.format, edition.languageCode);
  const { whatsapp } = storeConfig();
  const topic = `I have a question about ${work.title}${author ? ` by ${author.name}` : ''} (${label}${edition.isbn13 ? `, ISBN ${edition.isbn13}` : ''})`;
  const notifyHref =
    whatsapp &&
    whatsappHref(
      whatsapp,
      whatsappText(
        `please tell me when ${work.title}${author ? ` by ${author.name}` : ''} (${label}) is back in stock`,
      ),
    );
  const free = zones ? freeDelivery(zones) : null;
  const returnsDays = content.settings.returnDays;
  const returns =
    returnsDays != null && content.pages.some((p) => p.slug === 'returns')
      ? { days: returnsDays, href: helpHref('returns') }
      : null;
  const rows = editionRows(work, edition);
  const look = lookInsideOf(edition, process.env.COVERS_BASE_URL);
  const choices = editionChoices(work, edition);
  const rating = work.rating && ratingLabel(work.rating);
  const isbn = edition.isbn13 ?? work.editions.find((e) => e.isbn13)?.isbn13 ?? null;
  const goodreads =
    goodreadsLink(isbn) ??
    `https://www.goodreads.com/search?${new URLSearchParams({ q: [work.title, author?.name].filter(Boolean).join(' ') })}`;
  const details = [
    ...editionDetails(edition),
    ...(work.breadcrumb.length
      ? [['Category', work.breadcrumb.map((c) => c.name).join(' › ')] as [string, string]]
      : []),
  ];
  const alsoBought = bought?.alsoBought ?? [];
  const moreByAuthor = byAuthor?.items.filter((b) => b.slug !== work.slug) ?? [];
  // Each book once on the page: the category's shelf leaves out what the others show.
  const shown = new Set([...alsoBought, ...moreByAuthor].map((b) => b.slug));
  const moreInCategory = inCategory?.items.filter((b) => b.slug !== work.slug && !shown.has(b.slug)) ?? [];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(origin, trail)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd(
            bookJsonLd(origin, work, edition, coverUrl(edition.coverPath, process.env.COVERS_BASE_URL), reviews),
          ),
        }}
      />
      <WhatsAppTopic topic={topic} />
      <BackBar
        title={work.title}
        backHref={primary ? categoryHref(primary.path) : booksHref()}
        backLabel={primary?.name ?? 'all books'}
      />

      <div className="mx-auto flex max-w-[1280px] flex-col px-4 pt-2.5 lg:gap-11 lg:px-8 lg:pt-6">
        <Breadcrumbs trail={trail} phoneTrail={trail.slice(1, -1)} />

        <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-x-4 gap-y-4 pt-3 lg:grid-cols-[minmax(440px,1fr)_minmax(440px,1fr)] lg:gap-x-14 lg:pt-0">
          {/* Cover: beside the title on phones; on its own shelf on desktop. */}
          <div className="lg:row-span-2 lg:flex lg:flex-col lg:items-center lg:rounded-xl lg:bg-soft lg:pt-9 lg:pb-7">
            <div className="relative w-full lg:w-[300px] lg:max-w-[70%] lg:shadow-[0_26px_40px_-18px_color-mix(in_srgb,var(--color-ink)_55%,transparent)]">
              <BookCover
                slug={work.slug}
                title={work.title}
                titleUr={titleUr}
                author={author?.name}
                coverPath={edition.coverPath}
                sizes="(min-width: 1024px) 300px, 112px"
                // The page's largest image: load it at once, ahead of the rest.
                eager
              />
              {look && <LookInsideCoverLink look={look} />}
            </div>
            <div
              aria-hidden
              className="hidden h-3.5 w-[82%] bg-shelf shadow-[0_10px_14px_-10px_color-mix(in_srgb,var(--color-ink)_45%,transparent)] lg:block"
            />
            {look && <LookInsideLinks look={look} />}
          </div>

          <div className="flex min-w-0 flex-col gap-1.5 lg:gap-1.5">
            <h1 className="font-serif text-2xl leading-[1.15] font-bold text-balance lg:text-[42px] lg:leading-[1.08] lg:tracking-[-0.02em]">
              {work.title}
            </h1>
            {titleUr && (
              <p lang="ur" dir="rtl" className="self-start font-urdu text-xl leading-[1.9] text-ink-2 lg:text-2xl">
                {titleUr}
              </p>
            )}
            <div className="flex flex-col gap-1.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-[18px]">
              {authors.length > 0 && (
                <p className="text-[15px]">
                  by{' '}
                  {authors.map((a, i) => (
                    <Fragment key={a.slug}>
                      {i > 0 && (i === authors.length - 1 ? ' and ' : ', ')}
                      <Link
                        href={authorHref(a.slug)}
                        className="relative font-bold underline underline-offset-2 hover:decoration-2"
                      >
                        {a.name}
                        <LinkPending />
                      </Link>
                    </Fragment>
                  ))}
                </p>
              )}
              {work.rating && rating && (
                <a href="#ratings" className="inline-flex items-center gap-1.5 text-sm text-ink-2 lg:text-[15px]">
                  <span aria-hidden className="tracking-[1px] text-star">
                    {stars(work.rating.rating)}
                  </span>
                  <strong className="text-ink">{rating.value}</strong>
                  <span>({rating.count})</span>
                </a>
              )}
            </div>
            {work.original && (
              <p className="text-sm text-ink-2">
                Translation of{' '}
                <Link
                  href={bookHref(work.original.slug)}
                  className="relative font-semibold underline underline-offset-2"
                >
                  {work.original.title}
                  <LinkPending />
                </Link>
                {work.original.originalLanguage && ` (${languageName(work.original.originalLanguage)})`}
              </p>
            )}
            {others.map((r) => (
              <p key={r.label} className="text-sm text-ink-3">
                {r.label} {r.people.map((p) => p.name).join(', ')}
              </p>
            ))}
            <p className="mt-0.5 inline-flex h-6 items-center self-start rounded-md bg-soft px-2 text-xs font-bold text-ink-2 lg:hidden">
              {label.split(', ').reverse().join(' · ')}
            </p>
          </div>

          <div className="col-span-2 flex flex-col gap-2.5 lg:col-span-1 lg:col-start-2 lg:gap-5">
            <Choices choices={choices} />
            <div className="flex flex-col gap-2.5 lg:gap-1.5 lg:border-y lg:border-line lg:py-4">
              <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 tabular-nums lg:gap-x-3">
                <span className="text-[28px] font-extrabold lg:text-[34px] lg:font-bold">
                  {formatPKR(edition.price.pricePaisa)}
                </span>
                {edition.price.wasPaisa != null && (
                  <s className="text-[13px] text-faint lg:text-[17px]">
                    <span className="sr-only">was </span>
                    {formatPKR(edition.price.wasPaisa)}
                  </s>
                )}
                {edition.price.percentOff != null && (
                  <>
                    <span className="text-[13px] font-bold text-bad lg:hidden">Save {edition.price.percentOff}%</span>
                    <span className="hidden rounded bg-bad-soft px-2 py-0.5 text-sm font-bold text-bad lg:inline">
                      −{edition.price.percentOff}%, save {formatPKR(edition.price.wasPaisa! - edition.price.pricePaisa)}
                    </span>
                  </>
                )}
              </p>
              <p className="flex items-center gap-2 text-[15px]">
                <span aria-hidden className={cn('size-2 shrink-0 rounded-full lg:size-[9px]', DOT[stock.tone])} />
                {stock.label}
              </p>
            </div>
            <BuyBox
              editionId={edition.id}
              title={work.title}
              editionLabel={label}
              pricePaisa={edition.price.pricePaisa}
              state={edition.availability.state}
              stockLabel={stock.label}
              stockDot={DOT[stock.tone]}
              notifyHref={notifyHref}
              cover={{
                slug: work.slug,
                title: work.title,
                titleUr,
                author: author?.name,
                coverPath: edition.coverPath,
              }}
              together={togetherPicks(bought?.together ?? [])}
            />
            <div className="flex flex-wrap items-center gap-x-6">
              <WishlistButton slug={work.slug} title={work.title} variant="full" className="-ml-2" />
              {whatsapp && (
                <a
                  href={whatsappHref(whatsapp, whatsappText(topic))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden min-h-11 items-center gap-2 text-[15px] font-semibold text-whatsapp hover:underline lg:inline-flex"
                >
                  <WhatsAppGlyph className="size-5" />
                  Ask about this book on WhatsApp
                </a>
              )}
            </div>
            <DeliveryBox editionId={edition.id} free={free} returns={returns} />
          </div>
        </div>

        {rows.length > 1 && (
          <>
            <PhoneEditions rows={rows} />
            <DesktopEditions rows={rows} />
          </>
        )}

        <div className="grid gap-x-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-labelledby="about" className="flex min-w-0 flex-col gap-3 pt-6 lg:pt-0">
            <h2 id="about" className="font-serif text-xl font-semibold lg:text-[28px]">
              About this book
            </h2>
            {work.description && (
              <ReadMore>
                {work.description.split(/\n{2,}/).map((para, i) => (
                  <p key={i} className="whitespace-pre-line">
                    {para}
                  </p>
                ))}
              </ReadMore>
            )}
            {details.length > 0 && (
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-xl border border-line bg-surface p-4 text-[15px] lg:grid-cols-[140px_minmax(0,1fr)] lg:gap-x-0 lg:gap-y-0 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
                {details.map(([name, value]) => (
                  <Fragment key={name}>
                    <dt className="text-ink-3 lg:border-b lg:border-line lg:py-2 lg:text-sm">{name}</dt>
                    <dd className="text-right font-semibold [overflow-wrap:anywhere] tabular-nums lg:border-b lg:border-line lg:py-2 lg:text-left lg:text-sm">
                      {value}
                    </dd>
                  </Fragment>
                ))}
              </dl>
            )}
            {work.series.length > 0 && (
              <ul className="flex flex-col gap-1 text-[15px]">
                {work.series.map((s) => (
                  <li key={s.slug}>
                    Book {s.position} of <strong>{s.name}</strong>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {profile && author && (profile.bio || profile.workCount > 1) && (
            <aside
              aria-labelledby="author"
              className="mt-6 flex flex-col gap-3 self-start rounded-xl border border-line bg-surface p-5 lg:mt-0 lg:p-6"
            >
              <div className="flex items-center gap-3.5">
                <AuthorAvatar
                  name={profile.name}
                  slug={profile.slug}
                  photoPath={profile.photoPath}
                  sizes="56px"
                  className="size-14 text-xl"
                />
                <div className="flex flex-col">
                  <p className="text-[13px] font-semibold text-ink-3">About the author</p>
                  <h2 id="author" className="font-serif text-2xl font-bold">
                    {profile.name}
                  </h2>
                </div>
              </div>
              {profile.bio && <p className="text-[15px] leading-relaxed text-ink-2">{profile.bio}</p>}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Link
                  href={authorHref(profile.slug)}
                  className="inline-flex min-h-11 items-center self-start rounded-lg border-[1.5px] border-ink px-3.5 text-sm font-semibold hover:bg-ink hover:text-paper"
                >
                  All books by {profile.name} ({profile.workCount})
                </Link>
                <AlertButton
                  target={{ kind: 'NEW_BOOKS', authorSlug: profile.slug }}
                  label="Notify me of new books"
                  setLabel="We’ll tell you about new books"
                  look="link"
                  detail={`by ${profile.name}`}
                  className="text-sm"
                />
              </div>
            </aside>
          )}
        </div>

        {look && <LookInside title={work.title} look={look} />}

        <section
          id="ratings"
          aria-labelledby="ratings-title"
          className="flex scroll-mt-16 flex-col gap-3 pt-7 lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:pt-0"
        >
          <div className="flex flex-col gap-2">
            <h2 id="ratings-title" className="font-serif text-xl font-semibold lg:text-[28px]">
              Ratings
            </h2>
            {work.rating && rating ? (
              <div className="flex items-center gap-3">
                <span className="text-4xl font-extrabold tabular-nums lg:text-5xl">{rating.value}</span>
                <span className="flex flex-col">
                  <span aria-hidden className="text-lg tracking-[1px] text-star">
                    {stars(work.rating.rating)}
                  </span>
                  <span className="text-[13px] text-ink-3">{rating.count}</span>
                </span>
              </div>
            ) : (
              <p className="text-[15px] text-ink-2">Readers rate and review this book on Goodreads.</p>
            )}
          </div>
          <a
            href={goodreads}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-[10px] border-[1.5px] border-ink px-5 font-bold hover:bg-ink hover:text-paper lg:self-center"
          >
            Read reviews on Goodreads
            <ExternalLinkIcon aria-hidden className="size-4" />
            <span className="sr-only">(opens Goodreads)</span>
          </a>
        </section>

        {reviews && <ReviewsSection slug={work.slug} reviews={reviews} />}
      </div>

      {/* Readers' own pairings (two customers or more): nothing until orders make some. */}
      <Shelf id="shelf-also-bought" title="Readers also bought" books={alsoBought} />
      {moreInCategory.length > 0 && primary && (
        <Shelf
          id="shelf-category"
          title={`More in ${primary.name}`}
          href={categoryHref(primary.path)}
          books={moreInCategory.slice(0, 6)}
        />
      )}
      {moreByAuthor.length > 0 && author && (
        <Shelf
          id="shelf-author"
          title={`More by ${author.name}`}
          href={authorHref(author.slug)}
          books={moreByAuthor.slice(0, 6)}
        />
      )}
    </>
  );
}

/** Desktop: the language, format and publisher choices, each shown when there is more than one. */
function Choices({ choices }: { choices: ReturnType<typeof editionChoices> }) {
  const groups: [string, Choice[]][] = [
    ['Language', choices.languages],
    ['Format', choices.formats],
    ['Publisher', choices.publishers],
  ];
  const shown = groups.filter(([, options]) => options.length > 1);
  if (shown.length === 0) return null;
  return (
    <div className="hidden flex-col gap-3 lg:flex">
      {shown.map(([name, options]) => (
        <nav key={name} aria-label={name} className="flex flex-col gap-1.5">
          <span className="text-sm font-bold">{name}</span>
          <ul className="flex flex-wrap gap-2">
            {options.map((o) => (
              <li key={o.href + o.label}>
                <Link
                  href={o.href}
                  scroll={false}
                  replace
                  aria-current={o.current ? 'true' : undefined}
                  className={cn(
                    'relative flex min-h-[52px] flex-col justify-center rounded-lg border border-input bg-surface px-3.5 py-1.5 hover:border-ink',
                    o.current && 'border-2 border-ink bg-marigold-soft px-[13px]',
                  )}
                >
                  <span className="text-sm font-bold">{o.label}</span>
                  {o.note && <span className="text-[13px]">{o.note}</span>}
                  <LinkPending />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </div>
  );
}

function Thumb({ row }: { row: EditionRow }) {
  return (
    <span className="w-10 shrink-0">
      <BookCover {...row.cover} sizes="40px" bare />
    </span>
  );
}

/** Phones: "Other editions", the book's editions and translations in one list (design: m-product.html). */
function PhoneEditions({ rows }: { rows: EditionRow[] }) {
  return (
    <section aria-labelledby="editions-phone" className="-mx-4 pt-6 lg:hidden">
      <h2 id="editions-phone" className="px-4 pb-3 font-serif text-xl font-semibold">
        Other editions <span className="font-sans text-[15px] font-semibold text-ink-3">{rows.length}</span>
      </h2>
      <ul className="border-b border-line">
        {rows.map((r) => {
          const s = stockStatus(r.availability);
          return (
            <li key={r.id}>
              <Link
                href={r.href}
                scroll={false}
                replace
                aria-current={r.current ? 'true' : undefined}
                className={cn(
                  'relative flex items-center gap-3 border-t border-line px-4 py-3 hover:bg-soft',
                  r.current && 'bg-[#fffbf0]',
                )}
              >
                <Thumb row={r} />
                <span className="min-w-0 flex-1">
                  <strong className="block">
                    {r.label}
                    {r.titleUr && (
                      <span lang="ur" dir="rtl" className="block text-left font-urdu text-sm leading-[1.9] font-medium">
                        {r.titleUr}
                      </span>
                    )}
                  </strong>
                  <span className="block text-[13px] text-ink-3">
                    {[r.publisher, r.translator && `tr. ${r.translator}`].filter(Boolean).join(' · ') || ' '}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-ink-2">
                    <span aria-hidden className={cn('size-[7px] rounded-full', DOT[s.tone])} />
                    {s.label}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <strong className="tabular-nums">{formatPKR(r.price.pricePaisa)}</strong>
                  {r.current && (
                    <span className="inline-flex h-6 items-center rounded-md bg-soft px-2 text-xs font-bold text-ink-2">
                      This one
                    </span>
                  )}
                </span>
                <LinkPending />
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="px-4 pt-2.5 text-[13px] text-ink-3">
        Translations and other publishers of the same book are grouped here.
      </p>
    </section>
  );
}

/** Desktop: "All editions and translations", a table to compare them (design: Product.dc.html). */
function DesktopEditions({ rows }: { rows: EditionRow[] }) {
  const translators = rows.some((r) => r.translator);
  const years = rows.some((r) => r.year);
  return (
    <section aria-labelledby="editions-desk" className="hidden flex-col gap-4 lg:flex">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id="editions-desk" className="font-serif text-[28px] font-semibold">
          All editions and translations <span className="text-xl font-normal text-ink-3">({rows.length})</span>
        </h2>
        <span className="text-sm text-ink-3">
          Same book in different languages, formats and from different publishers
        </span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr className="bg-[#f7f8fa] text-left text-[13px] font-bold text-ink-2">
              <th scope="col" className="px-4 py-3">
                Edition
              </th>
              <th scope="col" className="px-4 py-3">
                Publisher
              </th>
              {translators && (
                <th scope="col" className="px-4 py-3">
                  Translator
                </th>
              )}
              {years && (
                <th scope="col" className="px-4 py-3">
                  Year
                </th>
              )}
              <th scope="col" className="px-4 py-3">
                Price
              </th>
              <th scope="col" className="px-4 py-3">
                Availability
              </th>
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const s = stockStatus(r.availability);
              const outOfStock = r.availability.state === 'out_of_stock' && !r.current;
              return (
                <tr key={r.id} className={cn('border-t border-line', r.current && 'bg-[#fffbf0]')}>
                  <td className="px-4 py-3.5">
                    <span className="flex items-center gap-3">
                      <span className="w-[30px] shrink-0">
                        <BookCover {...r.cover} sizes="30px" bare />
                      </span>
                      <span className="flex flex-col">
                        <span className="font-bold">{r.label}</span>
                        {r.titleUr && (
                          <span lang="ur" dir="rtl" className="self-start font-urdu text-sm leading-[1.7]">
                            {r.titleUr}
                          </span>
                        )}
                        {r.current && <span className="text-xs font-bold text-pre">Showing this edition</span>}
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3.5">{r.publisher ?? '—'}</td>
                  {translators && <td className="px-4 py-3.5">{r.translator ?? '—'}</td>}
                  {years && <td className="px-4 py-3.5 tabular-nums">{r.year ?? '—'}</td>}
                  <td className="px-4 py-3.5 font-bold tabular-nums">{formatPKR(r.price.pricePaisa)}</td>
                  <td className="px-4 py-3.5">
                    <span className="inline-flex items-center gap-[7px]">
                      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', DOT[s.tone])} />
                      {s.label}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {r.current ? (
                      <span className="inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink px-3.5 text-sm font-semibold">
                        Selected
                      </span>
                    ) : outOfStock ? (
                      <AlertButton
                        target={{ kind: 'BACK_IN_STOCK', editionId: r.id }}
                        label="Notify me"
                        setLabel="We’ll tell you"
                        look="small"
                        detail={r.label}
                      />
                    ) : (
                      <Link
                        href={r.href}
                        scroll={false}
                        replace
                        className="relative inline-flex min-h-10 items-center rounded-lg border-[1.5px] border-ink px-3.5 text-sm font-semibold hover:bg-ink hover:text-paper"
                      >
                        Select<span className="sr-only">: {r.label}</span>
                        <LinkPending />
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
