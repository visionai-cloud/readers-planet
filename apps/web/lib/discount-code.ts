import type { CheckoutQuote, QuoteCode } from '@rp/shared/checkout';

// The discount code a shopper typed: kept in the browser beside the cart, sent with each price check and with the
// order. The shop decides whether it applies (packages/shared/src/coupons.ts).

/** The code to send with the order: one that applies now, else none (one that doesn't would refuse the order). */
export const codeForOrder = (quote: Pick<CheckoutQuote, 'code'> | null | undefined) =>
  quote?.code && !quote.code.problem ? quote.code.code : null;

/**
 * Whether to forget the code after a price check: the shop doesn't have it (or has switched it off). Sent again with
 * every check it would only count towards the address's tries. A real code that doesn't apply yet is kept: more books,
 * or the city, may make it apply.
 */
export const forgetCode = (code: QuoteCode | null) => !!code?.problem && code.offer === '';
