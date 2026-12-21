import type { BookFormat, PrismaClient, Supply } from './generated/prisma/client';

/**
 * Sample data for local development and tests. Prices are sample values, publishers are placeholders,
 * and ISBNs are left empty so nothing here passes for real store data. Safe to run more than once.
 */

// A shelf is a name, or a name and the shelves inside it.
const CATEGORIES: [string, string, string | null, (string | [string, string[]])[]][] = [
  [
    'fiction',
    'Fiction',
    null,
    ['Literary fiction', 'Classics', 'Crime and thrillers', 'Fantasy', 'Pakistani writing in English'],
  ],
  ['urdu-books', 'Urdu books', 'اردو کتب', ['Novels', 'Afsanay', 'Shayari', 'Translations into Urdu']],
  [
    'non-fiction',
    'Non-fiction',
    null,
    [
      ['Self-help', ['Habits and productivity', 'Mindfulness']],
      'Business and money',
      'History',
      'Biography and memoir',
    ],
  ],
  ['children', 'Children', null, ['Ages 0–3', 'Ages 4–7', 'Ages 8–12', 'Teens']],
  ['exam-and-academic', 'Exam and academic', null, ['CSS and PMS', 'MDCAT and ECAT', 'O and A levels']],
  ['islamic', 'Islamic', null, ['Quran and tafseer', 'Seerah']],
];

const slug = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

type EditionSeed = {
  title: string;
  titleUr?: string;
  lang: string;
  format: BookFormat;
  publisher: string;
  price: number;
  sale?: number;
  stock: number;
  supply?: Supply;
  etaDays?: number;
  isDefault?: boolean;
};
type WorkSeed = {
  slug: string;
  title: string;
  titleUr?: string;
  lang: string;
  author: string;
  category: string;
  translationOf?: string;
  editions: EditionSeed[];
};

const WORKS: WorkSeed[] = [
  {
    slug: 'atomic-habits',
    title: 'Atomic Habits',
    lang: 'en',
    author: 'James Clear',
    category: 'non-fiction/self-help/habits-and-productivity',
    editions: [
      {
        title: 'Atomic Habits',
        lang: 'en',
        format: 'PAPERBACK',
        publisher: 'Sample Publisher A',
        price: 146_000,
        sale: 109_500,
        stock: 12,
        isDefault: true,
      },
      {
        title: 'Atomic Habits',
        lang: 'en',
        format: 'PAPERBACK',
        publisher: 'Sample Publisher B',
        price: 89_500,
        stock: 30,
      },
      {
        title: 'Atomic Habits',
        lang: 'en',
        format: 'HARDCOVER',
        publisher: 'Sample Publisher A',
        price: 320_000,
        stock: 0,
        supply: 'ON_ORDER',
        etaDays: 21,
      },
    ],
  },
  {
    slug: 'atomic-habits-urdu',
    title: 'Atomic Habits (Urdu translation)',
    titleUr: 'ایٹمی عادتیں',
    lang: 'ur',
    author: 'James Clear',
    category: 'urdu-books/translations-into-urdu',
    translationOf: 'atomic-habits',
    editions: [
      {
        title: 'Atomic Habits',
        titleUr: 'ایٹمی عادتیں',
        lang: 'ur',
        format: 'PAPERBACK',
        publisher: 'Sample Urdu Publisher',
        price: 85_000,
        stock: 8,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'peer-e-kamil',
    title: 'Peer-e-Kamil',
    titleUr: 'پیرِ کامل',
    lang: 'ur',
    author: 'Umera Ahmed',
    category: 'urdu-books/novels',
    editions: [
      {
        title: 'Peer-e-Kamil',
        titleUr: 'پیرِ کامل',
        lang: 'ur',
        format: 'PAPERBACK',
        publisher: 'Sample Urdu Publisher',
        price: 120_000,
        stock: 20,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'raja-gidh',
    title: 'Raja Gidh',
    titleUr: 'راجہ گدھ',
    lang: 'ur',
    author: 'Bano Qudsia',
    category: 'urdu-books/novels',
    editions: [
      {
        title: 'Raja Gidh',
        titleUr: 'راجہ گدھ',
        lang: 'ur',
        format: 'PAPERBACK',
        publisher: 'Sample Urdu Publisher',
        price: 110_000,
        stock: 0,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'the-psychology-of-money',
    title: 'The Psychology of Money',
    lang: 'en',
    author: 'Morgan Housel',
    category: 'non-fiction/business-and-money',
    editions: [
      {
        title: 'The Psychology of Money',
        lang: 'en',
        format: 'PAPERBACK',
        publisher: 'Sample Publisher A',
        price: 135_000,
        stock: 15,
        isDefault: true,
      },
    ],
  },
  {
    slug: 'home-fire',
    title: 'Home Fire',
    lang: 'en',
    author: 'Kamila Shamsie',
    category: 'fiction/pakistani-writing-in-english',
    editions: [
      {
        title: 'Home Fire',
        lang: 'en',
        format: 'PAPERBACK',
        publisher: 'Sample Publisher B',
        price: 225_000,
        stock: 4,
        isDefault: true,
      },
    ],
  },
];

export async function seed(db: PrismaClient): Promise<void> {
  // Category tree
  for (const [i, [rootSlug, name, nameUr, children]] of CATEGORIES.entries()) {
    const root = await db.category.upsert({
      where: { path: rootSlug },
      update: { name, nameUr, sortOrder: i },
      create: { slug: rootSlug, path: rootSlug, depth: 0, name, nameUr, sortOrder: i },
    });
    for (const [j, entry] of children.entries()) {
      const [child, inner] = typeof entry === 'string' ? [entry, []] : entry;
      const path = `${rootSlug}/${slug(child)}`;
      const sub = await db.category.upsert({
        where: { path },
        update: { name: child, sortOrder: j },
        create: { slug: slug(child), path, depth: 1, name: child, parentId: root.id, sortOrder: j },
      });
      for (const [k, leaf] of inner.entries()) {
        await db.category.upsert({
          where: { path: `${path}/${slug(leaf)}` },
          update: { name: leaf, sortOrder: k },
          create: {
            slug: slug(leaf),
            path: `${path}/${slug(leaf)}`,
            depth: 2,
            name: leaf,
            parentId: sub.id,
            sortOrder: k,
          },
        });
      }
    }
  }

  const ids = new Map<string, string>();
  for (const w of WORKS) {
    const author = await db.contributor.upsert({
      where: { slug: slug(w.author) },
      update: {},
      create: { slug: slug(w.author), name: w.author },
    });
    const work = await db.work.upsert({
      where: { slug: w.slug },
      update: { title: w.title, titleUr: w.titleUr ?? null },
      create: {
        slug: w.slug,
        title: w.title,
        titleUr: w.titleUr ?? null,
        originalLanguage: w.lang,
        ...(w.translationOf ? { originalWorkId: ids.get(w.translationOf)!, relationType: 'TRANSLATION' as const } : {}),
      },
    });
    ids.set(w.slug, work.id);

    await db.workContributor.upsert({
      where: { workId_contributorId_role: { workId: work.id, contributorId: author.id, role: 'AUTHOR' } },
      update: {},
      create: { workId: work.id, contributorId: author.id, role: 'AUTHOR' },
    });
    const category = await db.category.findUniqueOrThrow({ where: { path: w.category } });
    // A sample book that moved shelf: its old primary category goes, so it keeps exactly one.
    await db.workCategory.deleteMany({ where: { workId: work.id, isPrimary: true, categoryId: { not: category.id } } });
    await db.workCategory.upsert({
      where: { workId_categoryId: { workId: work.id, categoryId: category.id } },
      update: { isPrimary: true },
      create: { workId: work.id, categoryId: category.id, isPrimary: true },
    });

    // Editions have no natural key in sample data, so replace them only while none has been ordered.
    const ordered = await db.orderItem.count({ where: { edition: { workId: work.id } } });
    if (ordered === 0) {
      await db.edition.deleteMany({ where: { workId: work.id } });
      for (const e of w.editions) {
        const publisher = await db.publisher.upsert({
          where: { slug: slug(e.publisher) },
          update: {},
          create: { slug: slug(e.publisher), name: e.publisher },
        });
        await db.edition.create({
          data: {
            workId: work.id,
            titleAsPrinted: e.title,
            titleAsPrintedUr: e.titleUr ?? null,
            languageCode: e.lang,
            format: e.format,
            publisherId: publisher.id,
            pricePaisa: e.price,
            salePricePaisa: e.sale ?? null,
            stockQty: e.stock,
            supply: e.supply ?? 'STOCKED',
            etaDays: e.etaDays ?? null,
            isDefault: e.isDefault ?? false,
          },
        });
      }
    }
  }

  // Delivery zones. Fees are sample values until the client gives real rates.
  const zones = [
    { name: 'Lahore', cities: ['Lahore'], firstKgPaisa: 15_000, extraKgPaisa: 5_000, etaMinDays: 1, etaMaxDays: 2 },
    {
      name: 'Major cities',
      cities: ['Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar'],
      firstKgPaisa: 25_000,
      extraKgPaisa: 10_000,
      etaMinDays: 2,
      etaMaxDays: 4,
    },
    { name: 'Rest of Pakistan', cities: [], firstKgPaisa: 30_000, extraKgPaisa: 12_000, etaMinDays: 3, etaMaxDays: 6 },
  ];
  for (const [i, z] of zones.entries()) {
    await db.shippingZone.upsert({
      where: { name: z.name },
      update: {},
      create: { ...z, freeOverPaisa: 300_000, sortOrder: i },
    });
  }
}
