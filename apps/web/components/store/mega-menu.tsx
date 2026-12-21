'use client';

import type { CategoryNode } from '@rp/shared/catalog';
import { ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, MenuIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type Ref } from 'react';
import { allOf, bookCount, categoryCount } from '@/lib/categories';
import { AUTHORS_HREF, CATEGORIES_HREF, categoryHref } from '@/lib/routes';
import { cn } from '@/lib/utils';

const TRIGGER = '-ml-4 inline-flex h-[46px] items-center gap-2 px-4 font-bold hover:bg-soft';
const noChange = () => () => {};

/** Shelves listed under each group before its View all (the design shows five). */
const SHELF_LINKS = 5;
/**
 * How long the pointer rests on a department before its shelves show: crossing rows on the way to the shelves
 * (diagonally, from Fiction down to its panel) doesn't switch department.
 */
const HOVER_INTENT_MS = 150;

/**
 * Desktop: Browse categories opens a panel under the nav row (design: MegaMenu.dc.html). The departments run down the
 * left; resting the pointer on one (or choosing it with Enter) shows its shelves on the right, with View all and the
 * way to every category and author. Escape, a click outside, scrolling the page or following any of its links closes
 * it; a panel taller than the screen scrolls on its own. Phones keep the two-tap drawer (category-menu.tsx).
 */
export function MegaMenu({ categories }: { categories: CategoryNode[] }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLAnchorElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const intent = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [maxHeight, setMaxHeight] = useState<number | undefined>();
  const pathname = usePathname();
  const ready = useSyncExternalStore(
    noChange,
    () => true,
    () => false,
  );

  // A new page closes it (its own links close it too, even to the page already open).
  useEffect(() => setOpen(false), [pathname]);
  const close = () => setOpen(false);
  // The panel fits the screen below the nav row, and scrolls itself when taller.
  useLayoutEffect(() => {
    if (open && panel.current) setMaxHeight(window.innerHeight - panel.current.getBoundingClientRect().top - 12);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    // A click outside, or the keyboard moving on past it, closes it.
    const onOutside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    // The header doesn't follow the page on desktop: scrolling the page away closes the menu, rather than leave its
    // dimmed backdrop behind.
    const onScroll = () => setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('focusin', onOutside);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(intent.current);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('focusin', onOutside);
      window.removeEventListener('scroll', onScroll);
    };
  }, [open]);

  const dept = categories[current];
  const Chevron = open ? ChevronUpIcon : ChevronDownIcon;

  return (
    <div ref={root} className="contents">
      {ready ? (
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => {
            // Each time it opens, it starts at the first department.
            if (!open) setCurrent(0);
            setOpen(!open);
          }}
          className={cn(TRIGGER, open && 'bg-ink text-paper hover:bg-ink')}
        >
          <MenuIcon aria-hidden className="size-[18px]" />
          Browse categories
          <Chevron aria-hidden className="size-4" />
        </button>
      ) : (
        // Until the page's script runs (or without it), the same control leads to every category.
        <Link href={CATEGORIES_HREF} className={TRIGGER}>
          <MenuIcon aria-hidden className="size-[18px]" />
          Browse categories
          <ChevronDownIcon aria-hidden className="size-4" />
        </Link>
      )}

      {open && (
        <>
          {/* The page below dims; a click on it closes the menu (outside the menu, the listener above). */}
          <div
            aria-hidden
            onClick={() => setOpen(false)}
            className="absolute inset-x-0 top-full z-30 h-[100dvh] bg-ink/40"
          />
          <div
            id={panelId}
            role="region"
            aria-label="Browse categories"
            className="absolute inset-x-0 top-full z-40 mx-auto max-w-[1280px] px-8"
          >
            <div
              ref={panel}
              style={{ maxHeight }}
              className="flex overflow-y-auto overscroll-contain rounded-b-[14px] border border-t-0 border-line bg-surface shadow-[0_24px_48px_-20px_color-mix(in_srgb,var(--color-ink)_45%,transparent)]"
            >
              <ul className="w-[270px] shrink-0 border-r border-line bg-paper py-3">
                {categories.map((c, i) => (
                  <li key={c.path}>
                    <button
                      type="button"
                      aria-current={i === current ? 'true' : undefined}
                      onPointerEnter={() => {
                        clearTimeout(intent.current);
                        intent.current = setTimeout(() => setCurrent(i), HOVER_INTENT_MS);
                      }}
                      onPointerLeave={() => clearTimeout(intent.current)}
                      // Chosen with Enter (or a click): its shelves are next, so focus goes there. Focus alone doesn't
                      // switch, so tabbing back from the shelves keeps them.
                      onClick={() => {
                        clearTimeout(intent.current);
                        setCurrent(i);
                        requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
                      }}
                      className={cn(
                        'flex min-h-11 w-full items-center justify-between gap-2 pr-[18px] pl-[22px] text-left text-[15px] font-medium hover:bg-soft',
                        i === current &&
                          'bg-marigold-soft font-bold shadow-[inset_4px_0_0_var(--color-marigold)] hover:bg-marigold-soft',
                      )}
                    >
                      <span className="flex min-w-0 items-baseline gap-2">
                        {c.name}
                        {c.nameUr && (
                          <span lang="ur" dir="rtl" className="font-urdu text-[13px] leading-[1.6] text-ink-3">
                            {c.nameUr}
                          </span>
                        )}
                      </span>
                      <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
                    </button>
                  </li>
                ))}
              </ul>

              {dept && (
                <Shelves dept={dept} total={categoryCount(categories)} headingRef={heading} onNavigate={close} />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** The chosen department: its name, its shelves (with theirs under each, the first few), and the way to all of them. */
export function Shelves({
  dept,
  total,
  headingRef,
  onNavigate,
}: {
  dept: CategoryNode;
  total: number;
  headingRef?: Ref<HTMLAnchorElement>;
  /** Called when one of its links is followed: the menu closes, even for the page already open. */
  onNavigate?: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-[22px] px-8 pt-[26px] pb-[22px]">
      <div className="flex items-baseline justify-between gap-4">
        <Link
          ref={headingRef}
          href={categoryHref(dept.path)}
          onClick={onNavigate}
          className="font-serif text-2xl font-bold hover:underline"
        >
          {dept.name}
        </Link>
        <Link href={categoryHref(dept.path)} onClick={onNavigate} className="text-[15px] font-semibold hover:underline">
          View {allOf(dept.name).replace(/^All /, 'all ')}
        </Link>
      </div>
      {dept.children.length > 0 ? (
        <ul className="grid grid-cols-4 gap-x-7 gap-y-[26px]">
          {dept.children.map((sub) => (
            <li key={sub.path} className="flex flex-col gap-[7px]">
              <Link
                href={categoryHref(sub.path)}
                onClick={onNavigate}
                className="text-[15px] font-bold hover:underline"
              >
                {sub.name}
                {sub.nameUr && (
                  <span lang="ur" dir="rtl" className="ml-1.5 font-urdu text-[13px] font-medium">
                    {sub.nameUr}
                  </span>
                )}
              </Link>
              {sub.children.length > 0 ? (
                // The shelf's own shelves: the first few, then the rest on its page.
                <>
                  {sub.children.slice(0, SHELF_LINKS).map((leaf) => (
                    <Link
                      key={leaf.path}
                      href={categoryHref(leaf.path)}
                      onClick={onNavigate}
                      className="text-sm text-ink-2 hover:text-ink hover:underline"
                    >
                      {leaf.name}
                    </Link>
                  ))}
                  <Link
                    href={categoryHref(sub.path)}
                    onClick={onNavigate}
                    className="text-sm font-semibold hover:underline"
                  >
                    View all<span className="sr-only">{allOf(sub.name).replace(/^All/, '')}</span>
                  </Link>
                </>
              ) : (
                <span className="text-[13px] text-ink-3">{bookCount(sub.workCount)}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-ink-2">{bookCount(dept.workCount)}.</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-ink-3">
        <span>Language and format are filters on every list, so they don’t appear as categories here.</span>
        <span className="flex flex-wrap gap-x-5 gap-y-1">
          <Link href={CATEGORIES_HREF} onClick={onNavigate} className="font-bold text-ink hover:underline">
            See all {total} categories A–Z
          </Link>
          <Link href={AUTHORS_HREF} onClick={onNavigate} className="font-bold text-ink hover:underline">
            Authors A–Z
          </Link>
        </span>
      </div>
    </div>
  );
}
