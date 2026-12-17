import { formatPakistaniMobile } from '@rp/shared';
import type { StoreContent } from '@rp/shared/content';
import Link from 'next/link';
import { footerLinks } from '@/lib/site-links';
import { WHATSAPP_GREETING, whatsappHref } from '@/lib/store';

const SOCIALS = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['tiktok', 'TikTok'],
  ['youtube', 'YouTube'],
] as const;

const LINK = 'text-on-dark-2 hover:text-surface hover:underline';

/**
 * The footer (design: store.js footer() on phones, SiteFooter.dc.html on desktop). Help and policy pages are linked
 * once staff publish them; the WhatsApp number, hours, socials, legal name and NTN once they are set. Nothing is shown
 * as a placeholder (CLAUDE.md: never invent store facts).
 */
export function SiteFooter({
  content: { settings, pages },
  whatsapp,
  bankTransfer,
  print,
}: {
  content: StoreContent;
  whatsapp: string | null;
  bankTransfer: boolean;
  print: boolean;
}) {
  const { phone, columns } = footerLinks(pages, { print });
  const socials = SOCIALS.flatMap(([key, label]) => (settings[key] ? [{ label, href: settings[key] }] : []));
  const whatsappLink = whatsapp && (
    <a
      href={whatsappHref(whatsapp, WHATSAPP_GREETING)}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold text-on-dark underline-offset-2 hover:underline"
    >
      {formatPakistaniMobile(whatsapp)}
    </a>
  );
  const year = new Date().getFullYear();

  return (
    <footer className="mt-8 bg-ink text-on-dark lg:mt-20">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-[18px] px-4 pt-7 pb-24 lg:gap-9 lg:px-8 lg:pt-[52px] lg:pb-[26px]">
        <div className="flex flex-col gap-[18px] lg:grid lg:grid-cols-[repeat(auto-fit,minmax(170px,1fr))] lg:gap-8">
          <div className="flex flex-col gap-3">
            <p translate="no" className="font-serif text-xl font-bold text-surface lg:text-[22px]">
              Readers Planet
            </p>
            <p className="hidden max-w-[240px] text-sm text-on-dark-2 lg:block">
              {print
                ? 'An online bookstore and print shop for readers across Pakistan.'
                : 'An online bookstore for readers across Pakistan.'}
            </p>
            {whatsapp && (
              <p className="hidden text-sm text-on-dark-2 lg:block">
                WhatsApp {whatsappLink}
                {settings.supportHours && (
                  <>
                    <br />
                    {settings.supportHours}
                  </>
                )}
              </p>
            )}
          </div>

          <nav aria-label="Help and policies" className="lg:hidden">
            <ul className="grid grid-cols-2 gap-x-4">
              {phone.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={`flex min-h-10 items-center text-sm ${LINK}`}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {columns.map((c) => (
            <nav key={c.title} aria-label={c.title} className="hidden flex-col gap-[9px] text-sm lg:flex">
              <h2 className="mb-0.5 font-sans text-sm font-bold text-surface">{c.title}</h2>
              {c.links.map((l) => (
                <Link key={l.href} href={l.href} className={LINK}>
                  {l.label}
                </Link>
              ))}
            </nav>
          ))}
        </div>

        <div className="flex flex-col gap-1.5 border-t border-surface/15 pt-4 text-xs text-on-dark-2 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-6 lg:gap-y-4 lg:pt-[22px] lg:text-[13px]">
          {whatsapp && (
            <p className="lg:hidden">
              WhatsApp {whatsappLink}
              {settings.supportHours && ` · ${settings.supportHours}`}
            </p>
          )}
          {socials.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 py-2 lg:py-0">
              <span className="mr-1.5 text-sm font-semibold text-surface">Follow us</span>
              {socials.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center rounded-full border border-surface/30 px-3.5 text-sm text-on-dark hover:underline"
                >
                  {s.label}
                </a>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-1.5 lg:flex-row lg:flex-wrap lg:gap-x-5 lg:gap-y-2">
            <p>Pay by cash on delivery{bankTransfer ? ' or bank transfer' : ''}</p>
            <p>
              © {year} Readers Planet
              {settings.legalName && ` · ${settings.legalName}`}
              {settings.ntn && ` · NTN ${settings.ntn}`}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
