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
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-8 min-h-[76px]">
        <Logo />
        <div className="flex items-center gap-7 text-ink-3">
          <span className="inline-flex items-center gap-2 font-[650] text-ink">
            <LockIcon aria-hidden className="size-[19px] text-brand" strokeWidth={2} />
            Secure checkout
          </span>
          {whatsapp && (
            <span>
              Questions?{' '}
              <a
                href={whatsappHref(whatsapp, whatsappText('I have a question about my order at checkout'))}
                target="_blank"
                rel="noopener noreferrer"
                className="font-[650] text-ink underline underline-offset-4"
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
    <footer className="mt-8 border-t border-line bg-soft lg:mt-16">
      {/* Room at the foot on phones for the bar with Place order. */}
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 pt-5 pb-28 text-[14.5px] text-ink-3 lg:px-8 lg:pb-5">
        <span>© {new Date().getFullYear()} Readers Planet</span>
        <nav aria-label="Policies">
          <ul className="flex flex-wrap gap-x-[22px]">
            {checkoutFooterLinks(pages).map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-flex min-h-11 items-center text-ink underline underline-offset-4">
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
