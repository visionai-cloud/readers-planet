import type { ReactNode } from 'react';
import { CheckoutFooter, CheckoutHeader } from '@/components/store/checkout-chrome';
import { ChromeSwitch } from '@/components/store/chrome-switch';
import { SiteFooter } from '@/components/store/site-footer';
import { PhoneChrome } from '@/components/store/phone-chrome';
import { SiteHeader, StoreStrip } from '@/components/store/site-header';
import { QuickViewHost } from '@/components/store/quick-view';
import { Toaster } from '@/components/store/toast';
import { WhatsAppButton } from '@/components/store/whatsapp-button';
import { getNavCategories, getPaymentMethods, getPrintOffer, getStoreContent } from '@/lib/api';
import { helpLink } from '@/lib/site-links';
import { storeConfig } from '@/lib/store';

export default async function StoreLayout({ children }: { children: ReactNode }) {
  const [categories, content, payments, print] = await Promise.all([
    getNavCategories(),
    getStoreContent(),
    getPaymentMethods(),
    getPrintOffer(),
  ]);
  const { whatsapp } = storeConfig();

  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-surface px-4 py-3 font-bold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <ChromeSwitch checkout={<CheckoutHeader whatsapp={whatsapp} />}>
        <PhoneChrome>
          <StoreStrip whatsapp={whatsapp} help={helpLink(content.pages)} />
          <SiteHeader categories={categories} print={print.open} />
        </PhoneChrome>
      </ChromeSwitch>
      {/* At least a screen tall, so the footer starts below the first screen: pages that fill in after loading (the
          cart and checkout read the shopper's cart in the browser) don't push it down while it's in view. */}
      <main id="main" tabIndex={-1} className="min-h-svh">
        {children}
      </main>
      <ChromeSwitch checkout={<CheckoutFooter pages={content.pages} />}>
        <SiteFooter
          content={content}
          whatsapp={whatsapp}
          bankTransfer={payments.bankAccounts.length > 0}
          print={print.open}
        />
      </ChromeSwitch>
      {whatsapp && <WhatsAppButton number={whatsapp} />}
      <Toaster />
      <QuickViewHost />
    </>
  );
}
