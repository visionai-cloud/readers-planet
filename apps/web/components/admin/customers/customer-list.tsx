'use client';

import { formatPakistaniMobile, formatPKR } from '@rp/shared';
import {
  MAX_CUSTOMER_NOTE,
  type AdminCustomer,
  type CustomerNoteView,
  type CustomerPrepay,
} from '@rp/shared/admin-customers';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, use, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Badge } from '@/components/admin/badge';
import { SaveStatus, TextArea } from '@/components/forms/fields';
import { DISCARD_QUESTION, useUnsavedWarning } from '@/components/forms/form-guard';
import { Button, buttonVariants } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import {
  customerDay,
  customerNoteLine,
  customerOrdersHref,
  customerOrdersLine,
  noteDraft,
  prepayNote,
  prepayView,
  whatsappChatHref,
  type NoteDraft,
  type PrepayView,
} from '@/lib/admin-customers';
import { useHydrated } from '@/lib/use-hydrated';
import { cn } from '@/lib/utils';

// The customers list and the chosen customer's panel beside it (design: admin/customers.html). The choice stays on the
// page: no phone number goes into the address.

const PANEL = 'customer-panel';

const Selection = createContext<{
  chosen: AdminCustomer | null;
  choose: (phone: string) => void;
  /** The chosen customer's notes have unsaved changes: choosing another customer asks first. */
  setUnsaved: (unsaved: boolean) => void;
}>({ chosen: null, choose: () => {}, setUnsaved: () => {} });

export function CustomerSelection({ items, children }: { items: AdminCustomer[]; children: React.ReactNode }) {
  const [phone, setPhone] = useState<string | null>(null);
  const unsaved = useRef(false);
  const setUnsaved = useCallback((value: boolean) => {
    unsaved.current = value;
  }, []);
  const choose = (next: string) => {
    if (next !== phone && unsaved.current && !window.confirm(DISCARD_QUESTION)) return;
    setPhone(next);
  };
  const chosen = items.find((c) => c.phone === phone) ?? null;
  return <Selection value={{ chosen, choose, setUnsaved }}>{children}</Selection>;
}

export function CustomerTable({ items }: { items: AdminCustomer[] }) {
  const { chosen, choose } = use(Selection);
  const hydrated = useHydrated();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="border-y border-line bg-[#f7f8fa] text-xs text-ink-2">
          <tr>
            <th scope="col" className="px-4 py-2.5 font-bold">
              Customer
            </th>
            <th scope="col" className="px-3 py-2.5 font-bold">
              City
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">
              Orders
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">
              Spent
            </th>
            <th scope="col" className="px-3 py-2.5 font-bold">
              Refused
            </th>
            <th scope="col" className="px-3 py-2.5 font-bold">
              Account
            </th>
            <th scope="col" className="px-4 py-2.5 font-bold">
              Last order
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((c) => {
            const current = chosen?.phone === c.phone;
            return (
              <tr
                key={c.phone}
                className={cn(
                  'border-b border-line align-top last:border-b-0',
                  current && 'bg-marigold-soft/50 shadow-[inset_3px_0_0_var(--color-marigold)]',
                )}
              >
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => choose(c.phone)}
                    disabled={!hydrated}
                    aria-pressed={current}
                    aria-controls={PANEL}
                    className="text-left font-semibold break-words underline underline-offset-2 disabled:no-underline"
                  >
                    {c.name}
                  </button>
                  <span className="block text-xs text-ink-3 tabular-nums">{formatPakistaniMobile(c.phone)}</span>
                </td>
                <td className="px-3 py-3">{c.city}</td>
                <td className="px-3 py-3 text-right tabular-nums">{c.orders}</td>
                <td className="px-3 py-3 text-right font-bold whitespace-nowrap tabular-nums">
                  {formatPKR(c.spentPaisa)}
                </td>
                <td className="px-3 py-3">
                  {c.refused > 0 || c.prepay.on ? (
                    <span className="flex flex-wrap gap-1">
                      {c.refused > 0 && <Badge tone="bad">{c.refused} refused</Badge>}
                      {/* Staff may put a number on prepay before any parcel comes back. */}
                      {c.prepay.on && <Badge tone="bad">Prepay only</Badge>}
                    </span>
                  ) : (
                    <span className="text-ink-3">None</span>
                  )}
                </td>
                <td className="px-3 py-3">{c.account ? 'Account' : <span className="text-ink-3">Guest</span>}</td>
                <td className="px-4 py-3 whitespace-nowrap">{customerDay(c.lastOrderAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The chosen customer in full, with a WhatsApp chat and their orders. Until one is chosen, a hint (wide screens). */
export function CustomerPanel() {
  const { chosen: c } = use(Selection);
  const heading = useRef<HTMLHeadingElement>(null);
  // Choosing a customer takes keyboard and screen reader users (and phones, where the panel is below) to it. Only a new
  // choice: the list refreshing (after a Prepay only change) leaves focus where it is.
  const phone = c?.phone;
  useEffect(() => {
    if (phone) heading.current?.focus();
  }, [phone]);
  return (
    <aside
      id={PANEL}
      aria-label="Customer details"
      className={cn(
        'flex-col gap-4 rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-4 lg:flex',
        c ? 'flex' : 'hidden',
      )}
    >
      {!c ? (
        <p className="text-sm text-ink-3">Choose a customer to see their orders, spend and account.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <h2 ref={heading} tabIndex={-1} className="font-serif text-xl font-bold break-words outline-none">
              {c.name}
            </h2>
            {c.refused > 0 && <Badge tone="bad">{c.refused} refused</Badge>}
            {c.prepay.on && <Badge tone="bad">Prepay only</Badge>}
          </div>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
            <dt className="text-ink-3">Phone</dt>
            <dd className="tabular-nums">{formatPakistaniMobile(c.phone)}</dd>
            <dt className="text-ink-3">City</dt>
            <dd>{c.city}</dd>
            <dt className="text-ink-3">First order</dt>
            <dd>{customerDay(c.firstOrderAt)}</dd>
            <dt className="text-ink-3">Orders</dt>
            <dd>{customerOrdersLine(c)}</dd>
            <dt className="text-ink-3">Spent</dt>
            <dd>
              <span className="font-bold tabular-nums">{formatPKR(c.spentPaisa)}</span>
              <span className="block text-xs text-ink-3">on delivered orders</span>
            </dd>
            <dt className="text-ink-3">Account</dt>
            <dd>{c.account ? 'Has an account' : 'Guest, no account'}</dd>
            {c.email && (
              <>
                <dt className="text-ink-3">Email</dt>
                <dd className="break-all">{c.email}</dd>
              </>
            )}
          </dl>
          <PrepaySwitch key={c.phone} customer={c} />
          <CustomerNotes key={`notes-${c.phone}`} customer={c} />
          <div className="flex flex-wrap gap-2">
            <a
              href={whatsappChatHref(c.phone)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              WhatsApp<span className="sr-only"> {c.name} (opens in a new tab)</span>
            </a>
            <Link href={customerOrdersHref(c)} className={buttonVariants({ size: 'sm' })}>
              View orders<span className="sr-only"> from {c.name}</span>
            </Link>
          </div>
        </>
      )}
    </aside>
  );
}

/**
 * Prepay only, set by hand (design: customers.html): staff put the number on prepay, or lift it after refusals (until
 * another parcel comes back). Ticked while the number must pay first, whichever decided it; the line under it says who.
 */
function PrepaySwitch({ customer: c }: { customer: AdminCustomer }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [pending, setPending] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The save's answer, until the refreshed list brings the customer back (then the list's, whatever it says).
  const [view, setView] = useState<PrepayView>({ local: null, seen: c.prepay });
  const next = prepayView(view, c.prepay);
  if (next !== view) setView(next);
  const prepay = next.local ?? c.prepay;
  const change = async (prepayOnly: boolean) => {
    if (pending !== null) return;
    setPending(prepayOnly);
    setError(null);
    // The refusals shown: a lift covers those only, and is refused if another parcel came back since.
    const res = await adminApi<{ prepay: CustomerPrepay }>('PUT', 'customers/prepay', {
      phone: c.phone,
      prepayOnly,
      refused: c.refused,
    });
    setPending(null);
    if (res.ok) setView((v) => ({ ...v, local: res.data.prepay }));
    else setError(res.message);
    // Either way the list catches up: the new state, or the parcel that came back.
    router.refresh();
  };
  return (
    <div className="flex flex-col gap-1 rounded-[10px] border border-line p-3">
      <label className="flex min-h-11 items-center gap-2.5 text-sm font-semibold lg:min-h-0">
        <input
          type="checkbox"
          checked={pending ?? prepay.on}
          // A press before the page's script runs would be lost. While saving it stays enabled (a disabled control
          // loses focus) and further presses are ignored.
          disabled={!hydrated}
          aria-busy={pending !== null || undefined}
          onChange={(e) => void change(e.target.checked)}
          aria-describedby={`prepay-note-${c.phone}`}
          className="size-[18px] accent-ink"
        />
        Prepay only (no cash on delivery)
      </label>
      <p id={`prepay-note-${c.phone}`} className="text-xs text-ink-3">
        {pending !== null ? 'Saving…' : prepayNote(prepay)}
      </p>
      <p role="alert" className="text-xs font-semibold text-bad empty:hidden">
        {error}
      </p>
    </div>
  );
}

/**
 * Staff's notes on the customer (design: customers.html's Notes), kept by number: here, and on each of their orders for
 * whoever calls them. Saved with the button; leaving them unsaved (another customer, a link, closing the tab) asks first.
 */
function CustomerNotes({ customer: c }: { customer: AdminCustomer }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const { setUnsaved } = use(Selection);
  const fromList = c.note?.text ?? '';
  const [draft, setDraft] = useState<NoteDraft>({ text: fromList, seen: fromList });
  const next = noteDraft(draft, fromList);
  if (next !== draft) setDraft(next);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  // Saved text waits for the list to bring it back; trailing spaces aren't a change (the save trims them).
  const unsaved = saved === null && !pending && next.text.trim() !== next.seen;
  useUnsavedWarning(unsaved);
  useEffect(() => {
    setUnsaved(unsaved);
    return () => setUnsaved(false);
  }, [unsaved, setUnsaved]);

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setSaved(null);
    const res = await adminApi<{ note: CustomerNoteView | null }>('PUT', 'customers/note', {
      phone: c.phone,
      note: next.text,
    });
    setPending(false);
    if (!res.ok) {
      setError(Object.values(res.errors)[0] ?? res.message);
      return;
    }
    const text = res.data.note?.text ?? '';
    setDraft((d) => ({ ...d, text }));
    setSaved(text ? 'Notes saved' : 'Notes cleared');
    router.refresh();
  };
  const id = `customer-notes-${c.phone}`;
  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-2">
      <TextArea
        id={id}
        label="Notes"
        hint={customerNoteLine(c.note)}
        rows={3}
        maxLength={MAX_CUSTOMER_NOTE}
        value={next.text}
        onChange={(e) => {
          setDraft({ ...next, text: e.target.value });
          setSaved(null);
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        {/* A press before the page's script runs would send the form as a plain page load: it waits. While saving it
            stays enabled (a disabled button loses focus) and further presses are ignored. */}
        <Button type="submit" size="sm" variant="outline" disabled={!hydrated} aria-busy={pending || undefined}>
          {pending ? 'Saving…' : 'Save notes'}
        </Button>
        <SaveStatus error={error} saved={saved} />
      </div>
    </form>
  );
}
