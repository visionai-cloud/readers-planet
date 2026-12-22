import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WishlistButton } from './wishlist-button';

describe('WishlistButton', () => {
  it('waits for the page’s script: a press before it would be lost', () => {
    const html = renderToStaticMarkup(<WishlistButton slug="dune" title="Dune" variant="overlay" />);
    expect(html).toMatch(
      /<button[^>]*disabled=""[^>]*aria-label="Save Dune to wishlist"|<button[^>]*aria-label="Save Dune to wishlist"[^>]*disabled=""/,
    );
  });
});
