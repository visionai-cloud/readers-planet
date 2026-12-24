import type { WorkCard } from '@rp/shared/catalog';

/** A book offered beside the cart: enough to show it and put its edition in the cart. */
export interface TogetherPick {
  slug: string;
  title: string;
  titleUr: string | null;
  author?: string;
  editionId: string;
  coverPath: string | null;
  /** What the shopper pays (the sale price when on sale). */
  pricePaisa: number;
}

/**
 * The Added sheet's "Often bought together" (design: m-product.html) from the API's books: only those that can be
 * ordered now, as the API sends (the page may have been cached since).
 */
export const togetherPicks = (cards: WorkCard[]): TogetherPick[] =>
  cards
    .filter((w) => w.edition.availability.canBuy)
    .map((w) => ({
      slug: w.slug,
      title: w.title,
      titleUr: w.titleUr,
      author: w.authors[0]?.name,
      editionId: w.edition.id,
      coverPath: w.edition.coverPath,
      pricePaisa: w.edition.price.pricePaisa,
    }));
