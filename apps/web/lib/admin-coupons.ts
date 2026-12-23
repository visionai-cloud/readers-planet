import { paisaToRupees, parseRupeesToPaisa } from '@rp/shared';
import {
  couponInputSchema,
  type AdminCoupon,
  type CouponInput,
  type CouponKind,
  type CouponStatus,
} from '@rp/shared/coupons';
import type { BadgeTone } from './admin-orders';

// The admin's discount codes page (design: admin/promotions.html): the form as typed, and the list's words.

export interface CouponForm {
  code: string;
  kind: CouponKind;
  percent: string;
  /** Rupees. */
  amount: string;
  /** Rupees; empty for none. */
  minOrder: string;
  /** Empty for the whole store. */
  categoryId: string;
  startsOn: string;
  endsOn: string;
  usageLimit: string;
  perCustomerLimit: string;
  isActive: boolean;
}

/** A new code (percentage off, the whole store, on), or the code as it is. */
export function couponToForm(c?: AdminCoupon): CouponForm {
  return {
    code: c?.code ?? '',
    kind: c?.kind ?? 'PERCENT',
    percent: c?.percentOff == null ? '' : String(c.percentOff),
    amount: c?.amountOffPaisa == null ? '' : paisaToRupees(c.amountOffPaisa),
    minOrder: c?.minOrderPaisa ? paisaToRupees(c.minOrderPaisa) : '',
    categoryId: c?.category?.id ?? '',
    startsOn: c?.startsOn ?? '',
    endsOn: c?.endsOn ?? '',
    usageLimit: c?.usageLimit == null ? '' : String(c.usageLimit),
    perCustomerLimit: c?.perCustomerLimit == null ? '' : String(c.perCustomerLimit),
    isActive: c?.isActive ?? true,
  };
}

/** The schema's fields, as the form names them. */
const FIELD: Record<string, keyof CouponForm> = {
  percentOff: 'percent',
  amountOffPaisa: 'amount',
  minOrderPaisa: 'minOrder',
};

/** The form as the API takes it, or each problem on its field. Rupees become paisa; blanks are none. */
export function couponFromForm(
  f: CouponForm,
): { ok: true; input: CouponInput } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const rupees = (key: 'amount' | 'minOrder', fallback: number | null) => {
    if (!f[key].trim()) return fallback;
    const paisa = parseRupeesToPaisa(f[key]);
    if (paisa === null) errors[key] = 'Enter an amount in rupees, like 2,000';
    return paisa ?? fallback;
  };
  const whole = (key: 'percent' | 'usageLimit' | 'perCustomerLimit') => {
    const v = f[key].trim();
    if (!v) return null;
    if (!/^\d{1,8}$/.test(v) || (key !== 'percent' && Number(v) < 1)) {
      errors[key] =
        key === 'percent' ? 'Enter the percentage off, 1 to 100' : 'Enter a whole number, 1 or more, or leave it empty';
      return null;
    }
    return Number(v);
  };
  const candidate = {
    code: f.code,
    kind: f.kind,
    // Only the value its type uses: the other field is hidden, and may hold anything.
    percentOff: f.kind === 'PERCENT' ? whole('percent') : null,
    amountOffPaisa: f.kind === 'FIXED' ? rupees('amount', null) : null,
    minOrderPaisa: rupees('minOrder', 0),
    categoryId: f.categoryId || null,
    startsOn: f.startsOn || null,
    endsOn: f.endsOn || null,
    usageLimit: whole('usageLimit'),
    perCustomerLimit: whole('perCustomerLimit'),
    isActive: f.isActive,
  };
  const parsed = couponInputSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const path = String(issue.path[0]);
      const key = FIELD[path] ?? (path as keyof CouponForm);
      // The schema's own words for the percentage (it also catches a value over 100).
      errors[key] ??= key === 'percent' ? 'Enter the percentage off, 1 to 100' : issue.message;
    }
  }
  return Object.keys(errors).length || !parsed.success ? { ok: false, errors } : { ok: true, input: parsed.data };
}

const STATUS: Record<CouponStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'ok' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  ended: { label: 'Ended', tone: 'neutral' },
  'used-up': { label: 'Used up', tone: 'neutral' },
  disabled: { label: 'Switched off', tone: 'bad' },
};
/** A code's state in words, with a colour (never the only signal). */
export const couponStatusBadge = (status: CouponStatus) => STATUS[status];

const DAY = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const day = (d: string) => DAY.format(new Date(`${d}T00:00:00+05:00`));

/** When a code works, for the list: `Until 31 Jan 2027`, `From 1 Jan 2027`, `No end`. */
export function couponWhen(c: Pick<AdminCoupon, 'startsOn' | 'endsOn' | 'status'>): string {
  const from = c.status === 'scheduled' && c.startsOn ? `From ${day(c.startsOn)}` : null;
  if (from) return c.endsOn ? `${from} to ${day(c.endsOn)}` : from;
  return c.endsOn ? `Until ${day(c.endsOn)}` : 'No end';
}
