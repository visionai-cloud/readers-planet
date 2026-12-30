import { formatPakistaniMobile } from '@rp/shared';
import type { AccountAddress } from '@rp/shared/account';
import type { Metadata } from 'next';
import { AccountTitle } from '@/components/store/account/account-section';
import { AddressBook } from '@/components/store/account/address-book';
import { accountGet, customerFor } from '@/lib/account-server';
import { getDeliveryZones, optional } from '@/lib/api';
import { namedCities } from '@/lib/delivery';
import { ADDRESSES_HREF } from '@/lib/routes';

export const metadata: Metadata = { title: 'Addresses', robots: { index: false, follow: false } };

/** Saved delivery addresses (design: Addresses.dc.html). Cities to choose from are the ones delivery zones name. */
export default async function AddressesPage() {
  const [{ addresses }, profile, zones] = await Promise.all([
    accountGet<{ addresses: AccountAddress[] }>('/addresses', ADDRESSES_HREF),
    customerFor(ADDRESSES_HREF),
    optional(getDeliveryZones(), 'delivery zones'),
  ]);
  return (
    <>
      <AccountTitle>Addresses</AccountTitle>
      <AddressBook
        initial={addresses}
        cities={namedCities(zones ?? [])}
        defaults={{ name: profile.name, phone: profile.phone ? formatPakistaniMobile(profile.phone) : '' }}
      />
    </>
  );
}
