import type { Metadata } from 'next';
import { WhatsAppTopic } from '@/components/store/whatsapp-topic';
import { BackBar } from '@/components/store/book/back-bar';
import { CartTitle } from '@/components/store/checkout/cart-title';
import { CartView } from '@/components/store/checkout/cart-view';
import { Shelf } from '@/components/store/shelf';
import { getWorks, optional } from '@/lib/api';
import { booksHref } from '@/lib/routes';

export const metadata: Metadata = { title: 'Your cart', robots: { index: false, follow: false } };

/** The cart (design: m-cart.html), then bestsellers to add. */
export default async function CartPage() {
  const suggestions = await optional(
    getWorks({ sort: 'bestselling', pageSize: 6, facets: false, availability: ['in_stock'] }),
    'suggestions',
  );
  return (
    <>
      <WhatsAppTopic topic="I have a question about my cart" />
      <BackBar title={<CartTitle />} backHref="/" backLabel="the shop" />
      <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-4 pt-3 lg:gap-6 lg:px-8 lg:pt-8">
        <h1 className="font-serif text-3xl font-bold max-lg:sr-only">Your cart</h1>
        <CartView />
      </div>
      {suggestions && suggestions.items.length > 0 && (
        <Shelf
          id="shelf-suggest"
          title="You might also like"
          href={booksHref({ sort: 'bestselling' })}
          books={suggestions.items}
        />
      )}
    </>
  );
}
