import type { StoreSettings } from '@rp/shared/content';
import type { Metadata } from 'next';
import { SettingsEditor } from '@/components/admin/content/settings-editor';
import { adminGet } from '@/lib/admin-session';

export const metadata: Metadata = { title: 'Store details' };

/** The store's contact details, returns period, social links and registered name. */
export default async function SettingsPage() {
  const settings = await adminGet<StoreSettings>('v1/admin/settings');
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="font-serif text-3xl font-bold">Store details</h1>
        <p className="text-ink-2">
          Shoppers see each detail once it is filled in. Leave anything you haven’t confirmed blank: the store leaves it
          out rather than guessing.
        </p>
      </div>
      <SettingsEditor settings={settings} />
    </div>
  );
}
