import { formatPakistaniMobile } from '@rp/shared';
import type { AccountAddress, AccountProfile } from '@rp/shared/account';
import type { Metadata } from 'next';
import { AddressBook } from '@/components/store/account/address-book';
import { accountGet } from '@/lib/account-server';
import { getDeliveryZones, optional } from '@/lib/api';
import { namedCities } from '@/lib/delivery';
import { ADDRESSES_HREF } from '@/lib/routes';

export const metadata: Metadata = { title: 'Addresses', robots: { index: false, follow: false } };

/** Saved delivery addresses (design: Addresses.dc.html). Cities to choose from are the ones delivery zones name. */
export default async function AddressesPage() {
  const [{ addresses }, profile, zones] = await Promise.all([
    accountGet<{ addresses: AccountAddress[] }>('/addresses', ADDRESSES_HREF),
    accountGet<AccountProfile>('', ADDRESSES_HREF),
    optional(getDeliveryZones(), 'delivery zones'),
  ]);
  return (
    <>
      <h1 className="font-serif text-[30px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[40px]">Addresses</h1>
      <AddressBook
        initial={addresses}
        cities={namedCities(zones ?? [])}
        defaults={{ name: profile.name, phone: profile.phone ? formatPakistaniMobile(profile.phone) : '' }}
      />
    </>
  );
}
