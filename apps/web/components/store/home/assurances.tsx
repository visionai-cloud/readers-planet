import { formatPakistaniMobile, formatPKR } from '@rp/shared';
import type { StoreSettings } from '@rp/shared/content';
import {
  BanknoteIcon,
  MessageCircleCheckIcon,
  MessageSquareIcon,
  TruckIcon,
  Undo2Icon,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { helpHref } from '@/lib/routes';

/**
 * What buying here is like, under the hero: cash on delivery, the call before anything ships, delivery across Pakistan,
 * then returns and WhatsApp help. Each states only what the store has set: the free-delivery threshold from the
 * delivery rates, the returns period and hours from the store's details, the number from the configuration. Returns
 * shows only once the policy page is published.
 */
export function Assurances({
  whatsapp,
  settings,
  free,
  returns,
}: {
  whatsapp: string | null;
  settings: StoreSettings;
  free: { overPaisa: number; everywhere: boolean } | null;
  returns: boolean;
}) {
  return (
    <section aria-label="Buying from Readers Planet" className="mx-auto mt-5 max-w-[1280px] px-4 lg:mt-7 lg:px-8">
      <ul className="grid gap-x-7 gap-y-[18px] border-t border-line-strong/40 pt-6 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(210px,1fr))]">
        <Assurance icon={BanknoteIcon} title="Cash on delivery">
          Pay when your books arrive.
        </Assurance>
        <Assurance icon={MessageCircleCheckIcon} title="Confirmed with you first">
          We call or WhatsApp before anything ships.
        </Assurance>
        <Assurance icon={TruckIcon} title="Across Pakistan">
          Fee by city at checkout.
          {free && ` Free over ${formatPKR(free.overPaisa)}${free.everywhere ? '' : ' in some cities'}.`}
        </Assurance>
        {returns && settings.returnDays != null && (
          <Assurance icon={Undo2Icon} title={`${settings.returnDays}-day returns`}>
            <Link href={helpHref('returns')} className="underline underline-offset-2">
              Returns and refunds
            </Link>
          </Assurance>
        )}
        {whatsapp && (
          <Assurance icon={MessageSquareIcon} title="Help on WhatsApp">
            {formatPakistaniMobile(whatsapp)}
            {settings.supportHours && `, ${settings.supportHours}`}
          </Assurance>
        )}
      </ul>
    </section>
  );
}

function Assurance({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3.5">
      <Icon aria-hidden className="mt-0.5 size-[26px] shrink-0 text-brand" strokeWidth={1.7} />
      <p className="min-w-0">
        <strong className="block">{title}</strong>
        <span className="text-sm text-ink-3">{children}</span>
      </p>
    </li>
  );
}
