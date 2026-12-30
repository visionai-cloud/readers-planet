import type { Metadata } from 'next';
import { connection } from 'next/server';
import StoreLayout from './(store)/layout';
import StoreNotFound from './(store)/not-found';
import { TORN_BOOK } from '@/components/store/empty/scenes';
import { preload } from 'react-dom';
import RootLayout from './layout';

export const metadata: Metadata = { title: 'Page not found · Readers Planet' };

/**
 * Any address the site has no page for: the store's own "not on our shelves", with its header and footer. Next.js
 * draws this one on the server, so it is there at once and without JavaScript, and (unlike a root not-found.tsx) sends
 * it with no other page. It stands outside the layouts, so it brings them. A page that calls notFound() (a book that is
 * gone) shows (store)/not-found.tsx, which Next.js draws in the browser. Needs `globalNotFound` in next.config.ts.
 */
export default async function GlobalNotFound() {
  // Asked for by a visitor, never while building: the shop's departments come from the API.
  await connection();
  preload(TORN_BOOK, { as: 'image', fetchPriority: 'high' });
  return (
    <RootLayout>
      <StoreLayout>
        <StoreNotFound />
      </StoreLayout>
    </RootLayout>
  );
}
