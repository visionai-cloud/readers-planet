import { formatPakistaniMobile } from '@rp/shared';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AccountNav } from '@/components/store/account/account-nav';
import { currentCustomer } from '@/lib/account-server';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * The account's pages: its sections beside (desktop) or above (phones) each page. Each page checks the customer is
 * signed in (and sends them to sign-in, back to that page, if not).
 */
export default async function AccountLayout({ children }: { children: ReactNode }) {
  const customer = await currentCustomer();
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-5 px-4 pt-5 pb-12 lg:flex-row lg:gap-10 lg:px-8 lg:pt-10 lg:pb-20">
      {customer && (
        <div className="lg:w-[220px] lg:shrink-0">
          <AccountNav
            name={customer.name}
            detail={customer.phone ? formatPakistaniMobile(customer.phone) : customer.email}
          />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-5 lg:gap-6">{children}</div>
    </div>
  );
}
