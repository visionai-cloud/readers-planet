import type { Metadata } from 'next';
import { Assurances } from '@/components/store/home/assurances';
import { Bestsellers } from '@/components/store/home/bestsellers';
import { Departments } from '@/components/store/home/departments';
import { Hero } from '@/components/store/home/hero';
import { HowItWorks } from '@/components/store/home/how-it-works';
import { PrintBand } from '@/components/store/home/print-band';
import { RequestBand } from '@/components/store/home/request-band';
import { Shelf } from '@/components/store/shelf';
import { SocialFeed } from '@/components/store/social-feed';
import {
  getDeliveryZones,
  getNavCategories,
  getPrintOffer,
  getSocialPosts,
  getStoreContent,
  getWorks,
  optional,
  type WorksQuery,
} from '@/lib/api';
import { freeDelivery } from '@/lib/delivery';
import { booksHref } from '@/lib/routes';
import { storeConfig } from '@/lib/store';

export const metadata: Metadata = {
  title: { absolute: 'Readers Planet: books delivered across Pakistan' },
  description:
    'Buy books online in Pakistan and pay cash on delivery. English and Urdu books, new releases and pre-orders.',
};

const SHELF_SIZE = 12;

type HomeShelf = { id: string; title: string; titleUr?: string; note?: string; query: WorksQuery; href: string };

/** The home page's shelves: what each loads, and the listing its "View all" opens. */
const NEW: HomeShelf = {
  id: 'shelf-new',
  title: 'New releases',
  note: 'Newest on our shelves',
  query: { sort: 'newest' },
  href: booksHref({ sort: 'newest' }),
};
const BEST: HomeShelf = {
  id: 'shelf-best',
  title: 'Bestsellers',
  note: 'What readers ordered most in the last 90 days',
  query: { sort: 'bestselling' },
  href: booksHref({ sort: 'bestselling' }),
};
const SOON: HomeShelf = {
  id: 'shelf-soon',
  title: 'Coming soon',
  note: 'Order now, and we send them when they are out',
  query: { sort: 'newest', availability: ['preorder'] },
  href: booksHref({ availability: ['preorder'] }),
};
const URDU: HomeShelf = {
  id: 'shelf-urdu',
  title: 'Urdu literature',
  titleUr: 'اردو ادب',
  query: { sort: 'newest', language: ['ur'] },
  href: booksHref({ language: ['ur'] }),
};

const load = ({ title, query }: HomeShelf) =>
  optional(
    getWorks({ pageSize: SHELF_SIZE, facets: false, ...query }).then((r) => r.items),
    `the ${title} shelf`,
  );

export default async function HomePage() {
  // Each shelf on its own: one failing query hides that shelf, not the page.
  const [categories, content, print, zones, posts, ...loaded] = await Promise.all([
    getNavCategories(),
    getStoreContent(),
    getPrintOffer(),
    optional(getDeliveryZones(), 'delivery charges'),
    getSocialPosts(),
    load(NEW),
    load(BEST),
    load(SOON),
    load(URDU),
  ]);
  // Every shelf failing means the catalog is down: show the error page, with Try again, not an empty store.
  if (loaded.every((books) => books === null)) throw new Error('The catalog API is unavailable');
  const [fresh, best, soon, urdu] = loaded.map((books) => books ?? []);
  const returnsPublished = content.pages.some((p) => p.slug === 'returns');

  return (
    <>
      <Hero categories={categories} />
      <Assurances
        whatsapp={storeConfig().whatsapp}
        settings={content.settings}
        free={zones ? freeDelivery(zones) : null}
        returns={returnsPublished}
      />
      <Departments categories={categories} />
      <Shelf {...shelfOf(NEW)} books={fresh!} belowFold />
      {print.open && <PrintBand />}
      <Bestsellers {...shelfOf(BEST)} books={best!} />
      <Shelf {...shelfOf(SOON)} books={soon!} belowFold />
      <Shelf {...shelfOf(URDU)} books={urdu!} belowFold tinted />
      <SocialFeed posts={posts} settings={content.settings} />
      <HowItWorks />
      <RequestBand />
    </>
  );
}

const shelfOf = ({ query: _, ...shelf }: HomeShelf) => shelf;
