import type { AdminZone } from '@rp/shared/admin-orders';
import type { StoreSettings } from '@rp/shared/content';
import type { AdminBankAccount } from '@rp/shared/payments';
import type { PrintRates } from '@rp/shared/print';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/admin/badge';
import { SettingsCard } from '@/components/admin/content/settings-card';
import { SettingsEditor } from '@/components/admin/content/settings-editor';
import { buttonVariants } from '@/components/ui/button';
import { adminGet } from '@/lib/admin-session';
import { optional } from '@/lib/api';
import { paymentRows } from '@/lib/admin-settings';

export const metadata: Metadata = { title: 'Store details' };

const linkClass = buttonVariants({ variant: 'outline', size: 'sm' });
const NOT_LOADED = 'This couldn’t be loaded just now. Reload the page to try again.';

/**
 * The store's details (contact, returns, social links, registered name), with how customers can pay and whether print
 * orders are open, each linking to where it is changed.
 */
export default async function SettingsPage() {
  // Only the details themselves are needed to edit them; the summaries below show what they can.
  const [settings, zones, accounts, print] = await Promise.all([
    adminGet<StoreSettings>('v1/admin/settings'),
    optional(adminGet<{ zones: AdminZone[] }>('v1/admin/shipping-zones'), 'delivery zones'),
    optional(adminGet<{ accounts: AdminBankAccount[] }>('v1/admin/bank-accounts'), 'bank accounts'),
    optional(adminGet<{ isOpen: boolean; rates: PrintRates | null }>('v1/admin/print/settings'), 'print settings'),
  ]);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex max-w-3xl flex-col gap-1">
        <h1 className="font-serif text-[26px] leading-tight font-bold">Store details</h1>
        <p className="text-sm text-ink-2">
          Shoppers see each detail once it is filled in. Leave anything you haven’t confirmed blank: the store leaves it
          out rather than guessing.
        </p>
      </div>

      <SettingsEditor settings={settings} />

      <SettingsCard title="Payments" note="How customers can pay at checkout" className="p-0">
        {!zones || !accounts ? (
          <p className="p-5 text-sm text-ink-2">{NOT_LOADED}</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line bg-soft/60 text-xs text-ink-2">
                <tr>
                  <th className="py-2.5 pr-3 pl-5 font-bold">Method</th>
                  <th className="px-3 py-2.5 font-bold">Status</th>
                  <th className="px-3 py-2.5 font-bold">Details</th>
                  <th className="py-2.5 pr-5 pl-3">
                    <span className="sr-only">Change</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {paymentRows({ zones: zones.zones, accounts: accounts.accounts }).map((row) => (
                  <tr key={row.method} className="border-b border-line last:border-b-0">
                    <th scope="row" className="py-3 pr-3 pl-5 font-bold">
                      {row.method}
                    </th>
                    <td className="px-3 py-3">
                      <Badge tone={row.status.tone}>{row.status.label}</Badge>
                    </td>
                    <td className="px-3 py-3">{row.details}</td>
                    <td className="py-2 pr-5 pl-3 text-right">
                      {row.link && (
                        <Link href={row.link.href} className={linkClass}>
                          {row.link.label}
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SettingsCard>

      <SettingsCard
        title="Print on demand"
        note="The customer price calculator uses these rates"
        action={
          <Link href="/admin/print/rates" className={linkClass}>
            Print rates
          </Link>
        }
      >
        {print ? (
          <p className="flex flex-wrap items-center gap-2.5 text-sm">
            <Badge tone={print.isOpen ? 'ok' : 'neutral'}>
              {print.isOpen ? 'Taking print orders' : 'Not taking print orders'}
            </Badge>
            <span className="text-ink-2">{print.rates ? 'Rates entered.' : 'No rates entered yet.'}</span>
          </p>
        ) : (
          <p className="text-sm text-ink-2">{NOT_LOADED}</p>
        )}
      </SettingsCard>
    </div>
  );
}
