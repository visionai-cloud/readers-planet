'use client';

import {
  BellIcon,
  BookOpenIcon,
  CalculatorIcon,
  Building2Icon,
  ChartColumnIcon,
  FileTextIcon,
  HomeIcon,
  ImageIcon,
  InboxIcon,
  LandmarkIcon,
  LayoutGridIcon,
  ListIcon,
  MapIcon,
  MenuIcon,
  PackageIcon,
  PenLineIcon,
  PhoneIcon,
  PrinterIcon,
  ReceiptIcon,
  SettingsIcon,
  StarIcon,
  TagIcon,
  TruckIcon,
  UploadIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { LogoMark } from '@/components/store/logo';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { adminNav, isCurrentLink, type AdminCounts } from '@/lib/admin-nav';
import { cn } from '@/lib/utils';

const ICONS: Record<string, LucideIcon> = {
  bell: BellIcon,
  home: HomeIcon,
  list: ListIcon,
  phone: PhoneIcon,
  receipt: ReceiptIcon,
  truck: TruckIcon,
  book: BookOpenIcon,
  grid: LayoutGridIcon,
  pen: PenLineIcon,
  building: Building2Icon,
  package: PackageIcon,
  upload: UploadIcon,
  inbox: InboxIcon,
  file: FileTextIcon,
  tag: TagIcon,
  settings: SettingsIcon,
  star: StarIcon,
  map: MapIcon,
  bank: LandmarkIcon,
  printer: PrinterIcon,
  calculator: CalculatorIcon,
  image: ImageIcon,
  users: UsersIcon,
  chart: ChartColumnIcon,
};

/** The sidebar's links, grouped; the current one marked (aria-current) with a marigold edge. */
function NavLinks({ counts, onNavigate }: { counts: AdminCounts | null; onNavigate?: () => void }) {
  const path = usePathname();
  const view = useSearchParams().get('view');
  return (
    <nav aria-label="Admin" className="flex flex-col gap-3.5 px-2.5 pt-1.5 pb-5">
      {adminNav(counts).map((g) => (
        <div key={g.title} className="flex flex-col gap-px">
          <span className="px-2.5 py-1 text-[11px] font-bold text-side-muted">{g.title}</span>
          {g.links.map((l) => {
            const Icon = ICONS[l.icon] ?? ListIcon;
            const current = isCurrentLink(l.href, path, view);
            return (
              <Link
                key={l.href}
                href={l.href}
                onClick={onNavigate}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-2.5 rounded-[7px] lg:min-h-9 px-2.5 text-sm font-medium text-side-ink hover:bg-surface/6 hover:text-surface',
                  current && 'bg-marigold/14 font-bold text-surface shadow-[inset_3px_0_0_var(--color-marigold)]',
                )}
              >
                <Icon aria-hidden className="size-4 shrink-0 opacity-90" />
                <span className="min-w-0 flex-1">{l.label}</span>
                {!!l.count && (
                  <span className="inline-flex h-5 min-w-[22px] items-center justify-center rounded-full bg-marigold px-1.5 text-[11px] font-extrabold text-ink tabular-nums">
                    {l.count}
                    <span className="sr-only"> waiting</span>
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2.5 px-[18px] pt-[18px] pb-3.5 text-surface">
      <LogoMark className="size-[30px]" />
      <span className="flex flex-col leading-tight">
        <b translate="no" className="font-serif text-[19px]">
          Readers Planet
        </b>
        <small className="text-[11px] font-semibold text-side-ink">Admin</small>
      </span>
    </Link>
  );
}

/** Desktop: the dark sidebar, beside every admin page (design: design/admin/*.html). */
export function AdminSidebar({ counts, footer }: { counts: AdminCounts | null; footer: React.ReactNode }) {
  return (
    <aside className="sticky top-0 hidden h-svh w-[248px] shrink-0 flex-col overflow-y-auto bg-side lg:flex print:hidden">
      <Brand />
      <NavLinks counts={counts} />
      <div className="mt-auto border-t border-surface/8 px-[18px] py-3.5 text-[13px] text-side-ink">{footer}</div>
    </aside>
  );
}

/** Phones: Menu opens the same sidebar as a drawer. */
export function AdminMenu({ counts, footer }: { counts: AdminCounts | null; footer: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="-ml-2 inline-flex h-11 items-center gap-2 rounded-lg px-2 text-sm font-bold hover:bg-soft lg:hidden">
        <MenuIcon aria-hidden className="size-5" />
        Menu
      </SheetTrigger>
      <SheetContent side="left" className="bg-side text-side-ink [&>[data-slot=sheet-close]]:text-surface">
        <SheetTitle className="sr-only">Admin menu</SheetTitle>
        <div className="flex flex-1 flex-col overflow-y-auto">
          <Brand />
          <NavLinks counts={counts} onNavigate={() => setOpen(false)} />
          <div className="mt-auto border-t border-surface/8 px-[18px] py-3.5 text-[13px]">{footer}</div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
