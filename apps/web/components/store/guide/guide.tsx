import { formatPakistaniMobile } from '@rp/shared';
import type { StoreContent } from '@rp/shared/content';
import { ChevronDownIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { LinkPending } from '@/components/store/link-pending';
import { buttonVariants } from '@/components/ui/button';
import { helpHref } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';
import { guideGroups } from '@/lib/site-links';
import { storeConfig } from '@/lib/store';
import { cn } from '@/lib/utils';
import styles from './guide.module.css';

/**
 * The help pages (and delivery) as one reader's guide: a page of paper, and at its side an index tab for every other
 * page, the open one red. Phones: one tab above the page, which opens the list. At its foot, how to ask the shop.
 */
export function Guide({
  title,
  path,
  intro,
  content,
  children,
}: {
  title: string;
  /** This page's address: its tab is the red one. */
  path: string;
  /** Under the title. */
  intro?: ReactNode;
  content: StoreContent;
  children: ReactNode;
}) {
  const groups = guideGroups(content.pages);
  const trail = [
    { name: 'Home', path: '/' },
    { name: title, path },
  ];
  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-3 pb-14 lg:px-8 lg:pt-6 lg:pb-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(siteUrl(), trail)) }}
      />
      <Breadcrumbs trail={trail} />
      <div className={styles.guide}>
        <nav aria-label="Help topics" className={styles.tabs}>
          {groups.map((g) => (
            <div key={g.title}>
              <p>{g.title}</p>
              <ul>
                {g.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} aria-current={l.href === path ? 'page' : undefined} className={styles.tab}>
                      {l.label}
                      <LinkPending />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        {/* Phones. A page of its own opens at the top again, so the list never stays open over it. */}
        <details key={path} className={styles.menu}>
          <summary>
            Help topics
            <ChevronDownIcon aria-hidden className="size-5" strokeWidth={2.4} />
          </summary>
          <nav aria-label="Help topics">
            {groups.map((g) => (
              <div key={g.title}>
                <p>{g.title}</p>
                <ul>
                  {g.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} aria-current={l.href === path ? 'page' : undefined}>
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </details>
        <article className={styles.sheet}>
          <h1 className="font-serif text-[34px] leading-[1.05] font-[650] tracking-[-0.022em] text-balance break-words lg:text-[50px]">
            {title}
          </h1>
          {intro}
          <div className="mt-6 lg:mt-8">{children}</div>
          <Questions content={content} path={path} />
        </article>
      </div>
    </div>
  );
}

/** The library's enquiry desk, with its bell: how to ask the shop. Nothing until there is a way to. */
function Questions({ content: { settings, pages }, path }: { content: StoreContent; path: string }) {
  const { whatsapp } = storeConfig();
  const contact = pages.some((p) => p.slug === 'contact') && path !== helpHref('contact');
  if (!whatsapp && !settings.supportEmail && !contact) return null;
  return (
    <aside className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4 rounded-3xl bg-soft px-5 py-5 lg:mt-12 lg:px-7 lg:py-6">
      <span aria-hidden className={styles.bell} />
      <div className="min-w-0 flex-[1_1_200px]">
        <h2 className="font-serif text-[21px] leading-tight font-[650] tracking-[-0.015em] lg:text-2xl">
          Questions about this?
        </h2>
        {(whatsapp || settings.supportEmail) && (
          <p className="mt-1 break-words text-ink-3">
            {[
              whatsapp && `WhatsApp ${formatPakistaniMobile(whatsapp)}`,
              settings.supportEmail && `${whatsapp ? 'email' : 'Email'} ${settings.supportEmail}`,
            ]
              .filter(Boolean)
              .join(' or ')}
            {settings.supportHours && `, ${settings.supportHours}`}
          </p>
        )}
      </div>
      {contact && (
        <Link href={helpHref('contact')} className={cn(buttonVariants({ variant: 'outline' }), 'bg-surface')}>
          Contact us
        </Link>
      )}
    </aside>
  );
}
