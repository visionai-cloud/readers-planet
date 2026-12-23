import { formatPakistaniMobile } from '@rp/shared';
import type { StoreContent } from '@rp/shared/content';
import { LockIcon } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/store/logo';
import { checkoutFooterLinks } from '@/lib/site-links';
import { whatsappHref, whatsappText } from '@/lib/store';

/**
 * The checkout's own header on desktop (design: Checkout.dc.html): the logo, that it is secure, and where to ask. No
 * menus or search to lead away mid-order. Phones keep the checkout's back bar.
 */
export function CheckoutHeader({ whatsapp }: { whatsapp: string | null }) {
  return (
    <header className="hidden border-b border-line bg-surface lg:block">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-8 py-2.5">
        <Logo />
        <div className="flex items-center gap-6 text-sm text-ink-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <LockIcon aria-hidden className="size-[18px]" strokeWidth={1.8} />
            Secure checkout
          </span>
          {whatsapp && (
            <span>
              Questions?{' '}
              <a
                href={whatsappHref(whatsapp, whatsappText('I have a question about my order at checkout'))}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ink underline-offset-2 hover:underline"
              >
                WhatsApp {formatPakistaniMobile(whatsapp)}
              </a>
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

/** The checkout's own footer (design: Checkout.dc.html): the policies, and nothing else to wander off to. */
export function CheckoutFooter({ pages }: { pages: StoreContent['pages'] }) {
  return (
    <footer className="mt-8 border-t border-line bg-surface lg:mt-16">
      {/* Room at the foot on phones for the bar with Place order. */}
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pt-5 pb-28 text-[13px] text-ink-2 lg:px-8 lg:pb-5">
        <span>© {new Date().getFullYear()} Readers Planet</span>
        <nav aria-label="Policies">
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {checkoutFooterLinks(pages).map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="underline-offset-2 hover:text-ink hover:underline">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
