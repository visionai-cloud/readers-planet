import { formatPKR } from '@rp/shared';
import type { AdminEdition } from '@rp/shared/catalog-admin';

/** An edition's price in the admin's tables: the sale price with the normal price struck through, when on sale. */
export function EditionPrice({ edition: e }: { edition: Pick<AdminEdition, 'pricePaisa' | 'salePricePaisa'> }) {
  if (e.salePricePaisa == null) return <>{formatPKR(e.pricePaisa)}</>;
  return (
    <>
      <span className="font-semibold">{formatPKR(e.salePricePaisa)}</span>{' '}
      <s className="text-faint">
        <span className="sr-only">was </span>
        {formatPKR(e.pricePaisa)}
      </s>
    </>
  );
}
