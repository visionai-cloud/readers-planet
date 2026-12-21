import { formatPKR } from '@rp/shared';
import type { WorkDetail } from '@rp/shared/catalog';
import { editionLabel } from './edition';

type Edition = WorkDetail['editions'][number];

/**
 * Quick view's edition buttons (design: QuickView.dc.html): each edition of the book with its price, the default
 * first and ones that can be bought before ones that can't. `editionId` is the card's edition, chosen to start with
 * (else the default).
 */
export function quickChoices(work: WorkDetail, editionId: string | undefined) {
  const rank = (e: Edition) => (e.isDefault ? 0 : e.availability.canBuy ? 1 : 2);
  const sorted = [...work.editions].sort((a, b) => rank(a) - rank(b));
  const choices = sorted.map((e) => ({
    id: e.id,
    label: `${editionLabel(e.format, e.languageCode)} · ${formatPKR(e.price.pricePaisa)}`,
    edition: e,
  }));
  const chosen = work.editions.find((e) => e.id === editionId) ?? sorted[0]!;
  return { choices, chosen };
}
