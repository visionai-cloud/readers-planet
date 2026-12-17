import type { AdminBankAccount } from '@rp/shared/payments';
import type { Metadata } from 'next';
import { BankAccountEditor } from '@/components/admin/orders/bank-account-editor';
import { adminGet } from '@/lib/admin-session';

export const metadata: Metadata = { title: 'Bank accounts' };

/** The shop's accounts for bank transfer: shown at checkout and on bank-transfer orders while active. */
export default async function BankAccountsPage() {
  const { accounts } = await adminGet<{ accounts: AdminBankAccount[] }>('v1/admin/bank-accounts');
  const active = accounts.filter((a) => a.isActive).length;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="font-serif text-3xl font-bold">Bank accounts</h1>
        <p className="text-ink-2">
          Customers who pay by bank transfer see these on their order page, with the amount and their order number as
          the reference. Check each number carefully: payments go where this page says.
        </p>
      </div>
      {active === 0 && (
        <p className="rounded-xl border border-line bg-surface p-5 font-semibold">
          No account is shown to customers, so checkout offers cash on delivery only.
        </p>
      )}
      {accounts.map((a) => (
        <BankAccountEditor key={a.id} account={a} />
      ))}
      <BankAccountEditor />
    </div>
  );
}
