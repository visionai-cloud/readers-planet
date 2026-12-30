import type { ReviewSort, WorkReviews } from '@rp/shared/reviews';
import type {
  AlsoBought,
  AlsoLike,
  CategoryNode,
  ContributorProfile,
  WorkCard,
  WorkDetail,
  WorkListResponse,
} from '@rp/shared/catalog';
import type { CustomerOrder, DeliveryZones } from '@rp/shared/checkout';
import type { PaymentMethods } from '@rp/shared/payments';
import type { CustomerPrintJob, PrintOffer } from '@rp/shared/print';
import type { SocialPost } from '@rp/shared/social';
import { storeSettingsSchema, type HelpPage, type StoreContent } from '@rp/shared/content';
import { notFound, permanentRedirect, unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';
import { cache } from 'react';
import { ApiError, apiErrorOf } from './api-error';
import { apiUrl } from './api-url';
import { browsableCategories } from './categories';
import { queryString, type ListingFilter } from './routes';

export { ApiError };

/** The API's own cache is 60 s (docs/API.md); caching longer here would only show staler data. */
const CATALOG_TTL = 60;

/**
 * GET from the API, from a server component. Any page that calls it renders at request time, never during
 * `next build` (CI and Docker builds have no API). The answer is kept in Next's data cache for `revalidate` seconds
 * under the `catalog` tag (catalog edits will revalidate it), so pages rendered per request don't each call the API.
 * `dynamic = 'force-dynamic'` would also skip the build, but it turns that cache off.
 */
export async function apiGet<T>(
  path: string,
  {
    revalidate = CATALOG_TTL,
    fetchImpl = fetch,
    requestTime = connection,
  }: { revalidate?: number; fetchImpl?: typeof fetch; requestTime?: () => Promise<void> } = {},
): Promise<T> {
  await requestTime();
  const res = await fetchImpl(apiUrl(path, { server: true }), {
    headers: { accept: 'application/json' },
    next: { revalidate, tags: ['catalog'] },
    // A moved book's 301 comes back as an error with the new slug, so the page redirects too rather than
    // showing the book under its old address.
    redirect: 'manual',
    // Internal network: anything slower than this is an outage, and the page should say so rather than hang.
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) {
    throw await apiErrorOf(res);
  }
  return (await res.json()) as T;
}

/** Query of GET /api/v1/works (docs/API.md), as the storefront uses it. */
export interface WorksQuery extends ListingFilter {
  q?: string;
  category?: string;
  /** An author's slug (AUTHOR role only). */
  author?: string;
  publisher?: string[];
  /** Books by any of these authors (the Author filter). */
  authors?: string[];
  /** Paisa. */
  priceMin?: number;
  priceMax?: number;
  /** Books rated this many stars and up on Goodreads. */
  rating?: number;
  page?: number;
  pageSize?: number;
  facets?: boolean;
}

export const worksPath = (q: WorksQuery) => `v1/works${queryString(q)}`;

/**
 * The API's 404 (an unknown or hidden category, a page past the end) as the site's 404 page; with `movedTo`, its
 * 301 `MOVED` (a book staff renamed) as a permanent redirect to the new address.
 */
export async function orNotFound<T>(promise: Promise<T>, movedTo?: (slug: string) => string): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    if (error instanceof ApiError && error.code === 'MOVED' && error.slug && movedTo)
      permanentRedirect(movedTo(error.slug));
    throw error;
  }
}

/** The delivery rates staff set, for the delivery page. */
export const getDeliveryZones = () => apiGet<DeliveryZones>('v1/delivery-zones').then((r) => r.zones);
/**
 * Cards for these books (a guest's wishlist), in that order; books shoppers can't see are left out. Not kept in the
 * data cache: each guest's list is its own address, rarely asked for twice.
 */
export const getCards = (
  slugs: string[],
  opts: { fetchImpl?: typeof fetch; requestTime?: () => Promise<void> } = {},
) =>
  slugs.length
    ? apiGet<{ items: WorkCard[] }>(`v1/cards?${new URLSearchParams({ slugs: slugs.join(',') })}`, {
        ...opts,
        revalidate: 0,
      }).then((r) => r.items)
    : Promise.resolve([]);
export const getCategories = () => apiGet<{ categories: CategoryNode[] }>('v1/categories').then((r) => r.categories);
// Memoized per request by path, so a page and its generateMetadata share one call.
const getWorksAt = cache((path: string) => apiGet<WorkListResponse>(path));
export const getWorks = (q: WorksQuery) => getWorksAt(worksPath(q));

/**
 * A listing's books: its page, or with phones' Show more books (`upto`) pages 1 to N together. Page 1 comes first
 * (with the filter counts and how many pages there are); the rest follow at once, without counts, to the last there is.
 */
export async function getListingWorks(
  q: WorksQuery,
  upto: number | undefined,
  fetchPage: (q: WorksQuery) => Promise<WorkListResponse> = getWorks,
): Promise<WorkListResponse> {
  const first = await fetchPage(q);
  if (!upto || upto < 2) return first;
  const last = Math.min(upto, first.pageCount ?? 1);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, last - 1) }, (_, i) => fetchPage({ ...q, page: i + 2, facets: false })),
  );
  return { ...first, items: [...first.items, ...rest.flatMap((r) => r.items)] };
}

/**
 * For optional parts of a page: an API failure is logged and gives null, so the rest of the page still renders.
 * Next's own control-flow errors (connection() during `next build`, notFound()…) are rethrown, never swallowed.
 */
export async function optional<T>(promise: Promise<T>, what: string): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    unstable_rethrow(error);
    console.error(`Could not load ${what}`, error);
    return null;
  }
}

/** Categories for the header, menu and footer; none when the API fails. Memoized per request (layout and page). */
export const getNavCategories = cache(
  async () => (await optional(getCategories().then(browsableCategories), 'categories for navigation')) ?? [],
);

/** No store details and no published pages: what the store shows when the API can't say. */
export const NO_STORE_CONTENT: StoreContent = { settings: storeSettingsSchema.parse({}), pages: [] };

/**
 * The store's details and published help pages, for the header, footer and homepage. Without them (the API failing)
 * those parts are left out rather than failing the page. Memoized per request.
 */
export const getStoreContent = cache(
  async () => (await optional(apiGet<StoreContent>('v1/store'), 'store details')) ?? NO_STORE_CONTENT,
);

/** The home page's social posts (the first six); none when the API fails, and the section is left out. */
export const getSocialPosts = async () =>
  (await optional(apiGet<{ posts: SocialPost[] }>('v1/social'), 'social posts'))?.posts ?? [];

/** How the shop takes payment besides cash on delivery (its bank accounts); none when the API fails. */
export const getPaymentMethods = cache(
  async () => (await optional(apiGet<PaymentMethods>('v1/payment-methods'), 'payment methods')) ?? { bankAccounts: [] },
);

/** Whether print on demand is open, and its rates; closed when the API can't say (its links stay hidden). */
export const getPrintOffer = cache(
  async () => (await optional(apiGet<PrintOffer>('v1/print'), 'print on demand')) ?? { open: false, rates: null },
);

/** A print job, by its link: never cached (it changes as staff work on it, and is private). Null when not found. */
export async function getPrintJob(number: number, token: string, { fetchImpl = fetch } = {}) {
  await connection();
  const res = await fetchImpl(apiUrl(`v1/print/jobs/${number}?${new URLSearchParams({ token })}`, { server: true }), {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5_000),
  });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw await apiErrorOf(res);
  return (await res.json()) as CustomerPrintJob;
}

export const getHelpPage = cache((slug: string) => apiGet<HelpPage>(`v1/pages/${encodeURIComponent(slug)}`));

// Memoized per request, so a page and its generateMetadata share one call.
export const getWork = cache((slug: string) => apiGet<WorkDetail>(`v1/works/${encodeURIComponent(slug)}`));

/** A book's published reviews, newest first unless asked, 10 a page, with how many give each number of stars. */
export const getWorkReviews = cache((slug: string, sort: ReviewSort = 'newest', page = 1) => {
  const query = new URLSearchParams({ sort, page: String(page) });
  return apiGet<WorkReviews>(`v1/works/${encodeURIComponent(slug)}/reviews?${query}`);
});
/** Every author with a book on the store, A to Z. */
export const getAuthors = () =>
  apiGet<{
    authors: { slug: string; name: string; nameUr: string | null; photoPath: string | null; workCount: number }[];
  }>('v1/contributors').then((r) => r.authors);

export const getContributor = cache((slug: string) =>
  apiGet<ContributorProfile>(`v1/contributors/${encodeURIComponent(slug)}`),
);

/** What a book's customers bought too (its page's shelf and the Added sheet's picks). */
export const getAlsoBought = (slug: string) => apiGet<AlsoBought>(`v1/works/${encodeURIComponent(slug)}/also-bought`);

/** The authors an author's customers bought too (their page's Readers also like). */
export const getAlsoLike = (slug: string) => apiGet<AlsoLike>(`v1/contributors/${encodeURIComponent(slug)}/also-like`);

/**
 * A customer's order, with the secret from their link: never cached (it changes as staff confirm it, and is private).
 * Null when the number or secret is wrong.
 */
export async function getCustomerOrder(
  number: number,
  token: string,
  { fetchImpl = fetch, requestTime = connection }: { fetchImpl?: typeof fetch; requestTime?: () => Promise<void> } = {},
) {
  await requestTime();
  const res = await fetchImpl(apiUrl(`v1/orders/${number}?${new URLSearchParams({ token })}`, { server: true }), {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5_000),
  });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw await apiErrorOf(res);
  return (await res.json()) as CustomerOrder;
}
