import { formatPakistaniMobile } from '@rp/shared';
import type { CategoryNode } from '@rp/shared/catalog';
import Link from 'next/link';
import { booksHref, categoryHref } from '@/lib/routes';
import { WHATSAPP_GREETING, whatsappHref } from '@/lib/store';

/**
 * The footer. Help and policy pages (delivery, returns, privacy…) are linked here as each one is written; the
 * returns policy waits for the client's real terms (CLAUDE.md).
 */
export function SiteFooter({ categories, whatsapp }: { categories: CategoryNode[]; whatsapp: string | null }) {
  return (
    <footer className="mt-12 bg-ink text-on-dark-2 lg:mt-20">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 pt-7 pb-24 lg:px-8 lg:pt-12 lg:pb-12">
        <p translate="no" className="font-serif text-xl font-bold text-paper">
          Readers Planet
        </p>
        <nav aria-label="Browse books">
          <ul className="grid grid-cols-2 gap-x-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <li>
              <Link href={booksHref()} className="flex min-h-11 items-center hover:text-paper hover:underline">
                All books
              </Link>
            </li>
            <li>
              <Link href="/track" className="flex min-h-11 items-center hover:text-paper hover:underline">
                Track your order
              </Link>
            </li>
            <li>
              <Link href="/delivery" className="flex min-h-11 items-center hover:text-paper hover:underline">
                Delivery
              </Link>
            </li>
            {categories.map((c) => (
              <li key={c.path}>
                <Link
                  href={categoryHref(c.path)}
                  className="flex min-h-11 items-center hover:text-paper hover:underline"
                >
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-col gap-1.5 border-t border-on-dark-border/40 pt-4 text-[13px]">
          <p>Cash on delivery across Pakistan.</p>
          {whatsapp && (
            <p>
              WhatsApp{' '}
              <a
                href={whatsappHref(whatsapp, WHATSAPP_GREETING)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-paper underline-offset-2 hover:underline"
              >
                {formatPakistaniMobile(whatsapp)}
              </a>
            </p>
          )}
          <p>© {new Date().getFullYear()} Readers Planet</p>
        </div>
      </div>
    </footer>
  );
}
