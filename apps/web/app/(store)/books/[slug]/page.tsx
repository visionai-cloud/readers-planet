import { formatPKR } from '@rp/shared';
import { SLUG_PATTERN, type AvailabilityState } from '@rp/shared/catalog';
import { goodreadsLink, ratingLabel } from '@rp/shared/content';
import { ExternalLinkIcon, StarIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthorFace } from '@/components/store/author/author-photo';
import { notFound } from 'next/navigation';
import { Fragment, type ReactNode } from 'react';
import { AlertButton } from '@/components/store/alerts/alert-button';
import { BackBar } from '@/components/store/book/back-bar';
import { buttonVariants } from '@/components/ui/button';
import { BuyBox } from '@/components/store/book/buy-box';
import { DetailsCard } from '@/components/store/book/details-card';
import { EditionCards } from '@/components/store/book/edition-cards';
import { LookInside } from '@/components/store/book/look-inside';
import { BookStage } from '@/components/store/book/stage/book-stage';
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
import { bookJsonLd, credits, editionDetails, editionRows, metaDescription, pickEdition } from '@/lib/book';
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
import { goodreadsStars } from '@/lib/rating';
import { WishlistButton } from '@/components/store/wishlist-button';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

const SHELF_SIZE = 7;
const HEADING = 'font-serif text-[27px] leading-[1.1] font-[650] tracking-[-0.016em] lg:text-[34px]';
/** Whether this edition can be bought, ordered or pre-ordered now. */
const canOrder = (state: AvailabilityState) => state === 'in_stock' || state === 'on_order' || state === 'preorder';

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

/**
 * A book: standing on a reading table, to turn round and open (BookStage); title and Goodreads rating; every edition and
 * translation; the edition's price, stock and buying controls; delivery for the shopper's city; the description, author
 * and details; what readers say; and shelves of more books.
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
  const rating = work.rating && ratingLabel(work.rating);
  const isbn = edition.isbn13 ?? work.editions.find((e) => e.isbn13)?.isbn13 ?? null;
  const goodreads =
    goodreadsLink(isbn) ??
    `https://www.goodreads.com/search?${new URLSearchParams({ q: [work.title, author?.name].filter(Boolean).join(' ') })}`;
  const details: [string, ReactNode][] = [
    ...editionDetails(edition),
    ...(work.breadcrumb.length > 0
      ? [['Shelf', <CategoryTrail key="shelf" trail={work.breadcrumb} />] as [string, ReactNode]]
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

      <div className="mx-auto flex max-w-[1280px] flex-col px-4 pt-1 lg:px-8 lg:pt-6">
        <Breadcrumbs trail={trail} phoneTrail={trail.slice(1, -1)} />

        <div className="mb-12 lg:mt-2.5 lg:mb-[76px] lg:grid lg:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)] lg:items-start lg:gap-x-9 xl:gap-x-[60px]">
          <BookStage
            // Another edition is another book in the hand: closed, front up.
            key={edition.id}
            book={{
              slug: work.slug,
              title: work.title,
              titleUr,
              author: author?.name,
              publisher: edition.publisher?.name ?? null,
              coverPath: edition.coverPath,
              languageCode: edition.languageCode,
              hardcover: edition.format === 'HARDCOVER',
              blurb: metaDescription(work.description, '', 330) || null,
            }}
            look={look}
          />

          {/* Phones: the price and the buttons come before the other editions, on the first screen. */}
          <div className="flex min-w-0 flex-col pt-3 lg:pt-5">
            <div>
              <h1
                className={cn(
                  'font-serif leading-[1.06] font-[660] tracking-[-0.022em] text-balance break-words',
                  work.title.length > 24
                    ? 'text-[23px] lg:text-[34px] xl:text-[42px]'
                    : 'text-[29px] lg:text-[44px] xl:text-[54px]',
                )}
              >
                {work.title}
              </h1>
              {titleUr && (
                <p
                  lang="ur"
                  dir="rtl"
                  className="w-max max-w-full font-urdu text-[22px] leading-[1.9] text-brand lg:text-[30px]"
                >
                  {titleUr}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-0.5 text-ink-3 lg:mt-2.5 lg:text-[17.5px]">
                {authors.length > 0 && (
                  <p className="min-h-9 content-center">
                    by{' '}
                    {authors.map((a, i) => (
                      <Fragment key={a.slug}>
                        {i > 0 && (i === authors.length - 1 ? ' and ' : ', ')}
                        <Link
                          href={authorHref(a.slug)}
                          className="relative font-bold text-ink underline-offset-4 hover:underline"
                        >
                          {a.name}
                          <LinkPending />
                        </Link>
                      </Fragment>
                    ))}
                  </p>
                )}
                {work.rating && rating && (
                  <a
                    href="#ratings"
                    className="-my-1 inline-flex min-h-11 items-center gap-1.5 underline underline-offset-4 hover:decoration-2 lg:my-0"
                  >
                    <StarIcon aria-hidden className="size-4 fill-star text-star lg:size-[18px]" />
                    <strong className="text-ink">{rating.value}</strong> on Goodreads
                    <span className="sr-only">, out of 5 from {rating.count}</span>
                  </a>
                )}
              </div>
              {work.original && (
                <p className="text-[15px] text-ink-3">
                  Translation of{' '}
                  <Link
                    href={bookHref(work.original.slug)}
                    className="relative font-semibold text-ink underline underline-offset-4"
                  >
                    {work.original.title}
                    <LinkPending />
                  </Link>
                  {work.original.originalLanguage && ` (${languageName(work.original.originalLanguage)})`}
                </p>
              )}
              {others.map((r) => (
                <p key={r.label} className="text-[15px] text-ink-3">
                  {r.label} {r.people.map((p) => p.name).join(', ')}
                </p>
              ))}
            </div>

            <EditionCards rows={rows} className="mt-4 max-lg:order-3 max-lg:mt-[22px]" />

            <div className="mt-1 flex flex-col lg:mt-[22px]">
              <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-0.5 lg:justify-start">
                <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 tabular-nums lg:gap-x-3">
                  <span className="text-[27px] leading-[1.1] font-extrabold tracking-[-0.01em] lg:text-[38px]">
                    {formatPKR(edition.price.pricePaisa)}
                  </span>
                  {edition.price.wasPaisa != null && (
                    <>
                      <s className="text-[15px] text-faint lg:text-lg">
                        <span className="sr-only">was </span>
                        {formatPKR(edition.price.wasPaisa)}
                      </s>
                      <span className="rounded-full bg-rose px-2.5 py-[3px] text-[13.5px] font-bold text-brand-ink lg:px-3 lg:py-1 lg:text-[15.5px]">
                        Save {formatPKR(edition.price.wasPaisa - edition.price.pricePaisa)}
                      </span>
                    </>
                  )}
                </p>
                <p className="flex items-center gap-2 text-[15px] text-ink-3 lg:text-base">
                  <span aria-hidden className={cn('size-2 shrink-0 rounded-full', STOCK_DOT[stock.tone])} />
                  {stock.label}
                </p>
              </div>
              {/* With more than one edition the cards say which this is. */}
              {rows.length < 2 && <p className="text-[15px] text-ink-3 lg:mt-1">{label}</p>}
              <div className="mt-2.5 lg:mt-4">
                <BuyBox
                  editionId={edition.id}
                  title={work.title}
                  editionLabel={label}
                  pricePaisa={edition.price.pricePaisa}
                  state={edition.availability.state}
                  stockLabel={stock.label}
                  stockDot={STOCK_DOT[stock.tone]}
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
              </div>
            </div>

            <div className="mt-3.5 flex flex-col items-start gap-x-6 max-lg:order-4 lg:mt-2.5 lg:flex-row lg:flex-wrap lg:items-center">
              <WishlistButton slug={work.slug} title={work.title} variant="full" />
              {canOrder(edition.availability.state) && (
                <AlertButton
                  target={{ kind: 'PRICE_DROP', editionId: edition.id }}
                  label="Tell me if the price drops"
                  setLabel="We’ll tell you if the price drops"
                  look="line"
                />
              )}
              {whatsapp && (
                <a
                  href={whatsappHref(whatsapp, whatsappText(topic))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-whatsapp hover:underline"
                >
                  <WhatsAppGlyph className="size-5" />
                  Ask about this book on WhatsApp
                </a>
              )}
            </div>
            <div className="mt-3.5 max-lg:order-5">
              <DeliveryBox editionId={edition.id} free={free} returns={returns} />
            </div>
          </div>
        </div>

        <div className="mb-12 grid items-start gap-9 lg:mb-[76px] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-11 xl:gap-[72px]">
          <section aria-labelledby="about" className="min-w-0">
            <h2 id="about" className={HEADING}>
              About this book
            </h2>
            {work.description && (
              <div className="mt-3 max-w-[620px] text-lg lg:mt-4 lg:text-[19.5px]">
                <ReadMore>
                  {work.description.split(/\n{2,}/).map((para, i) => (
                    <p key={i} className="text-pretty whitespace-pre-line">
                      {para}
                    </p>
                  ))}
                </ReadMore>
              </div>
            )}
            {work.series.length > 0 && (
              <ul className="mt-4 flex flex-col gap-1">
                {work.series.map((s) => (
                  <li key={s.slug}>
                    Book {s.position} of <strong>{s.name}</strong>
                  </li>
                ))}
              </ul>
            )}
            {profile && author && (profile.bio || profile.workCount > 1) && (
              <div
                role="group"
                aria-labelledby="author"
                className="mt-6 grid max-w-[620px] grid-cols-[52px_minmax(0,1fr)] gap-x-3.5 lg:mt-8 lg:grid-cols-[62px_minmax(0,1fr)] lg:gap-x-[18px]"
              >
                <AuthorFace
                  name={profile.name}
                  photoPath={profile.photoPath}
                  sizes="62px"
                  className="size-[52px] text-xl lg:size-[62px] lg:text-[23px]"
                />
                <div>
                  <h3 id="author" className="mt-[3px] font-serif text-[21px] leading-tight font-[650]">
                    <span className="sr-only">About the author: </span>
                    {profile.name}
                  </h3>
                  {profile.bio && <p className="mt-1.5 text-[16.5px] leading-relaxed text-ink-3">{profile.bio}</p>}
                  <div className="mt-1 flex flex-wrap items-center gap-x-5">
                    <Link
                      href={authorHref(profile.slug)}
                      className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4 hover:decoration-2"
                    >
                      All books by {profile.name} ({profile.workCount})
                    </Link>
                    <AlertButton
                      target={{ kind: 'NEW_BOOKS', authorSlug: profile.slug }}
                      label="Notify me of new books"
                      setLabel="We’ll tell you about new books"
                      look="link"
                      detail={`by ${profile.name}`}
                      className="text-[15px]"
                    />
                  </div>
                </div>
              </div>
            )}
          </section>
          <DetailsCard rows={details} />
        </div>

        {look && (
          <div className="mb-12 lg:mb-[76px]">
            <LookInside title={work.title} look={look} />
          </div>
        )}

        <section
          aria-labelledby="readers"
          className={cn(
            'mb-3 grid grid-cols-[minmax(0,1fr)] gap-[30px] rounded-3xl bg-soft px-[22px] py-7 lg:rounded-[28px] lg:p-[34px] xl:px-12 xl:py-[42px]',
            // Beside each other while there is nothing to read yet; with reviews, one under the other.
            !reviews?.summary.count && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-center lg:gap-11',
          )}
        >
          <div>
            <h2 id="readers" className={HEADING}>
              What readers say
            </h2>
            <section id="ratings" aria-labelledby="ratings-title" className="scroll-mt-28">
              {/* Named for its source: beside the shop's own reviews, a bare "Ratings" over a big 3.87 reads as ours. */}
              <h3 id="ratings-title" className="sr-only">
                Goodreads ratings
              </h3>
              {work.rating && rating ? (
                <div className="mt-3.5 mb-[18px] flex items-center gap-4">
                  <span className="font-serif text-[60px] leading-none font-[650] tracking-[-0.02em] tabular-nums">
                    {rating.value}
                  </span>
                  <span className="flex flex-col text-ink-3">
                    <span aria-hidden className="text-[21px] leading-none tracking-[2px] text-star">
                      {goodreadsStars(work.rating.rating)}
                    </span>
                    <span className="mt-1.5">{rating.count}</span>
                  </span>
                </div>
              ) : (
                <p className="mt-3 mb-[18px] text-[17px] text-ink-3">Readers rate and review this book on Goodreads.</p>
              )}
              <a
                href={goodreads}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: 'outline' }), 'max-[359px]:px-3.5')}
              >
                Read reviews on Goodreads
                <ExternalLinkIcon aria-hidden className="size-4" />
                <span className="sr-only">(opens Goodreads)</span>
              </a>
            </section>
          </div>
          {reviews && <ReviewsSection slug={work.slug} reviews={reviews} />}
        </section>
      </div>

      {/* Readers' own pairings (two customers or more): nothing until orders make some. */}
      <Shelf id="shelf-also-bought" title="Readers also bought" books={alsoBought} onBoards belowFold />
      {moreInCategory.length > 0 && primary && (
        <Shelf
          id="shelf-category"
          title={`More in ${primary.name}`}
          href={categoryHref(primary.path)}
          books={moreInCategory.slice(0, 6)}
          onBoards
          belowFold
        />
      )}
      {moreByAuthor.length > 0 && author && (
        <Shelf
          id="shelf-author"
          title={`More by ${author.name}`}
          href={authorHref(author.slug)}
          books={moreByAuthor.slice(0, 6)}
          onBoards
          belowFold
        />
      )}
    </>
  );
}

/** The shelves a book stands on, from its department down, each a link. */
const CategoryTrail = ({ trail }: { trail: { path: string; name: string }[] }) =>
  trail.map((c, i) => (
    <Fragment key={c.path}>
      {i > 0 && (
        <span aria-hidden className="text-rose-line">
          {' '}
          /{' '}
        </span>
      )}
      {/* A finger's height, without spreading the lines. */}
      <Link
        href={categoryHref(c.path)}
        className="-my-[11px] inline-block py-[11px] underline underline-offset-4 hover:decoration-2"
      >
        {c.name}
      </Link>
    </Fragment>
  ));
