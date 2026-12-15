import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/store/site-footer';
import { SiteHeader, StoreStrip } from '@/components/store/site-header';
import { WhatsAppButton } from '@/components/store/whatsapp-button';
import { getNavCategories } from '@/lib/api';
import { storeConfig } from '@/lib/store';

export default async function StoreLayout({ children }: { children: ReactNode }) {
  // Render at request time, never during `next build`: the build (CI, Docker) has no API to call. API answers are
  // still cached for a minute (lib/api.ts), so rendering a page doesn't mean calling the API.
  await connection();
  const categories = await getNavCategories();
  const { whatsapp } = storeConfig();

  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-surface px-4 py-3 font-bold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <StoreStrip whatsapp={whatsapp} />
      <SiteHeader categories={categories} />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter categories={categories} whatsapp={whatsapp} />
      {whatsapp && <WhatsAppButton number={whatsapp} />}
    </>
  );
}
