import { HELP_PAGES, type HelpSlug, type StoreContent } from '@rp/shared/content';
import { AUTHORS_HREF, booksHref, CATEGORIES_HREF, helpHref, PRINT_HREF, REQUEST_BOOK_HREF } from './routes';

// The footer's links, from the design (design/customer/assets/store.js and desktop/src/SiteFooter.dc.html). The store's
// own pages are always linked; a help or policy page only once staff publish it, so no link leads to an empty page.

export interface SiteLink {
  label: string;
  href: string;
}

type Entry = SiteLink | { page: HelpSlug; label?: string };

const DELIVERY: SiteLink = { label: 'Delivery and charges', href: '/delivery' };
const TRACK: SiteLink = { label: 'Track your order', href: '/track' };
const REQUEST: SiteLink = { label: 'Request a book', href: REQUEST_BOOK_HREF };
const PRINT: SiteLink = { label: 'Print on demand', href: PRINT_HREF };

/** The phone footer: one list, in the design's order. */
const PHONE: Entry[] = [
  { page: 'about' },
  { page: 'contact' },
  DELIVERY,
  { page: 'payment-methods' },
  TRACK,
  { page: 'returns' },
  { page: 'cancel-an-order' },
  REQUEST,
  PRINT,
  { page: 'faq' },
  { page: 'privacy' },
  { page: 'terms' },
  { page: 'careers' },
];

/** The desktop footer's columns. A column with nothing to link is left out. */
const COLUMNS: { title: string; links: Entry[] }[] = [
  {
    title: 'Shop',
    links: [
      { label: 'All categories', href: CATEGORIES_HREF },
      { label: 'Authors A–Z', href: AUTHORS_HREF },
      { label: 'New releases', href: booksHref() },
      { label: 'Bestsellers', href: booksHref({ sort: 'bestselling' }) },
      { label: 'Urdu books', href: booksHref({ language: ['ur'] }) },
    ],
  },
  {
    title: 'Help',
    links: [
      { page: 'faq', label: 'Help and FAQ' },
      DELIVERY,
      TRACK,
      { page: 'returns' },
      { page: 'payment-methods' },
      { page: 'cancel-an-order' },
      { page: 'contact' },
    ],
  },
  {
    title: 'Services',
    links: [PRINT, { label: 'Price calculator', href: `${PRINT_HREF}#price` }, REQUEST],
  },
  {
    title: 'About',
    links: [{ page: 'about' }, { page: 'our-shop' }, { page: 'careers' }, { page: 'publish-with-us' }],
  },
  {
    title: 'Legal',
    links: [{ page: 'terms' }, { page: 'privacy' }, { page: 'returns', label: 'Refund policy' }],
  },
];

/** `print`: whether print on demand is open (its links are left out until it is). */
export function footerLinks(pages: StoreContent['pages'], { print }: { print: boolean }) {
  const titles = new Map(pages.map((p) => [p.slug, p.title]));
  const resolve = (entries: Entry[]): SiteLink[] =>
    entries.flatMap((e) => {
      if (!('page' in e)) return print || !e.href.startsWith(PRINT_HREF) ? [e] : [];
      const title = titles.get(e.page);
      return title ? [{ label: e.label ?? title, href: helpHref(e.page) }] : [];
    });
  return {
    phone: resolve(PHONE),
    columns: COLUMNS.map((c) => ({ title: c.title, links: resolve(c.links) })).filter((c) => c.links.length > 0),
  };
}

/** A help page's address, once staff publish it; null before (so nothing links to an empty page). */
export function publishedHelpHref(pages: StoreContent['pages'], slug: HelpSlug): string | null {
  return pages.some((p) => p.slug === slug) ? helpHref(slug) : null;
}

/** Checkout's "By placing the order you agree to our terms and returns policy": each only once it is published. */
export function policyLinks(pages: StoreContent['pages']): SiteLink[] {
  return [
    { label: 'terms', href: publishedHelpHref(pages, 'terms') },
    { label: 'returns policy', href: publishedHelpHref(pages, 'returns') },
  ].flatMap((l) => (l.href ? [{ label: l.label, href: l.href }] : []));
}

/** The checkout's own footer (design: Checkout.dc.html): returns and privacy once published, and delivery. */
export function checkoutFooterLinks(pages: StoreContent['pages']): SiteLink[] {
  return [
    { label: 'Returns and refunds', href: publishedHelpHref(pages, 'returns') },
    DELIVERY,
    { label: 'Privacy', href: publishedHelpHref(pages, 'privacy') },
  ].flatMap((l) => (l.href ? [{ label: l.label, href: l.href }] : []));
}

const GUIDE = [
  ['help', 'Help'],
  ['about', 'About us'],
  ['legal', 'Policies'],
] as const;

/** The help pages' index tabs: every published page in its group, and the store's own delivery and tracking pages. */
export function guideGroups(pages: StoreContent['pages']): { title: string; links: SiteLink[] }[] {
  const titles = new Map(pages.map((p) => [p.slug, p.title]));
  return GUIDE.map(([group, title]) => ({
    title,
    links: [
      ...HELP_PAGES.filter((p) => p.group === group && titles.has(p.slug)).map((p) => ({
        label: titles.get(p.slug)!,
        href: helpHref(p.slug),
      })),
      ...(group === 'help' ? [DELIVERY, TRACK] : []),
    ],
  })).filter((g) => g.links.length > 0);
}
