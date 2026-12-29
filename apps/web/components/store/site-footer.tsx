import { formatPakistaniMobile } from '@rp/shared';
import type { StoreContent } from '@rp/shared/content';
import Link from 'next/link';
import shelfPhone from '@/assets/art/shelf-phone.webp';
import shelfWide from '@/assets/art/shelf-wide.webp';
import { footerLinks } from '@/lib/site-links';
import { WHATSAPP_GREETING, whatsappHref } from '@/lib/store';
import { LogoMark } from './logo';

const SOCIALS = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['tiktok', 'TikTok'],
  ['youtube', 'YouTube'],
] as const;

const LINK = 'text-ink-3 underline-offset-4 hover:text-ink hover:underline';

/**
 * The footer: the library's shelf running across the page, then the links. Help and policy pages are linked once staff
 * publish them; the WhatsApp number, hours, socials, legal name and NTN once they are set. Nothing is shown as a
 * placeholder (CLAUDE.md: never invent store facts).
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
      className="font-semibold text-ink underline-offset-4 hover:underline"
    >
      {formatPakistaniMobile(whatsapp)}
    </a>
  );
  const year = new Date().getFullYear();

  return (
    <footer className="mt-12 text-ink lg:mt-24">
      <FooterShelf />
      <div className="bg-soft">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-4 pt-9 pb-24 lg:gap-10 lg:px-8 lg:pt-12 lg:pb-8">
          <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(220px,1.6fr)_repeat(auto-fit,minmax(120px,1fr))] lg:gap-8">
            <div className="flex flex-col gap-2.5">
              <p translate="no" className="flex items-center gap-2.5 font-serif text-xl font-[650] lg:text-[22px]">
                <LogoMark className="size-[34px]" />
                Readers Planet
              </p>
              <p className="max-w-[260px] text-[15px] text-ink-3">
                {print
                  ? 'An online bookstore and print shop for readers across Pakistan.'
                  : 'An online bookstore for readers across Pakistan.'}
              </p>
              {whatsapp && (
                <p className="text-[15px] text-ink-3">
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
                    <Link href={l.href} className={`flex min-h-11 items-center text-[15px] ${LINK}`}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            {columns.map((c) => (
              <nav key={c.title} aria-label={c.title} className="hidden flex-col gap-2.5 text-[15px] lg:flex">
                <h2 className="mb-0.5 font-sans text-[15px] font-bold">{c.title}</h2>
                {c.links.map((l) => (
                  <Link key={l.href} href={l.href} className={LINK}>
                    {l.label}
                  </Link>
                ))}
              </nav>
            ))}
          </div>

          <div className="flex flex-col gap-2 border-t border-line-strong/50 pt-5 text-sm text-ink-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-6">
            {socials.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 py-1 lg:py-0">
                <span className="mr-1.5 font-semibold text-ink">Follow us</span>
                {socials.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center rounded-full border border-line-strong bg-surface px-4 text-ink hover:bg-brand-soft"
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
                {settings.legalName && `, ${settings.legalName}`}
                {settings.ntn && `, NTN ${settings.ntn}`}
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

/** The shelf that closes every page, drawn in the hero's hand. Decorative; loaded when the reader gets near it. */
function FooterShelf() {
  return (
    <picture aria-hidden>
      <source media="(min-width: 1024px)" srcSet={shelfWide.src} width={shelfWide.width} height={shelfWide.height} />
      {/* A plain image: it is already the right size for each screen, and is cropped, not scaled, to the page. */}
      <img
        src={shelfPhone.src}
        alt=""
        width={shelfPhone.width}
        height={shelfPhone.height}
        loading="lazy"
        decoding="async"
        className="block h-[110px] w-full object-cover object-left-bottom lg:h-[150px] lg:object-bottom"
      />
    </picture>
  );
}
