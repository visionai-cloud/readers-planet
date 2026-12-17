import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/store/site-footer';
import { SiteHeader, StoreStrip } from '@/components/store/site-header';
import { WhatsAppButton } from '@/components/store/whatsapp-button';
import { getNavCategories } from '@/lib/api';
import { storeConfig } from '@/lib/store';

export default async function StoreLayout({ children }: { children: ReactNode }) {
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
      {/* At least a screen tall, so the footer starts below the first screen: pages that fill in after loading (the
          cart and checkout read the shopper's cart in the browser) don't push it down while it's in view. */}
      <main id="main" tabIndex={-1} className="min-h-svh">
        {children}
      </main>
      <SiteFooter categories={categories} whatsapp={whatsapp} />
      {whatsapp && <WhatsAppButton number={whatsapp} />}
    </>
  );
}
