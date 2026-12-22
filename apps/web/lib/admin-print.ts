import { formatPKR, paisaToRupees, parseRupeesToPaisa } from '@rp/shared';
import { BINDINGS, PRINT_SIZES, printRatesSchema, type PrintRates, type StaffPrintJobCard } from '@rp/shared/print';

// The print rates form: every price typed in rupees, size multipliers as decimals (1.08), page limits and discounts
// as whole numbers. Read into the API's rates (paisa, thousandths), or the form's errors.

export type RatesForm = Record<string, string>;

const COMBOS = [
  ['bw', '70w'],
  ['bw', '80w'],
  ['bw', '80c'],
  ['std', '70w'],
  ['std', '80w'],
  ['std', '80c'],
  ['prem', '70w'],
  ['prem', '80w'],
  ['prem', '80c'],
] as const;
const SIZES = ['A5', '6x9', 'B5', 'A4'] as const;
const BINDS = ['paperback', 'hardcover', 'spiral'] as const;
const FINISH = ['matte', 'gloss'] as const;
export const DISCOUNT_ROWS = 3;

const rs = (p: number | null | undefined) => (p == null ? '' : paisaToRupees(p));

/** The rates as form values; blank everywhere before staff set them. */
export function ratesToForm(r: PrintRates | null): RatesForm {
  const f: RatesForm = {};
  for (const [i, p] of COMBOS) f[`page.${i}.${p}`] = rs(r?.perPage[i][p]);
  for (const s of SIZES) f[`size.${s}`] = r ? String(r.size[s] / 1000) : '';
  for (const b of BINDS) {
    f[`binding.${b}`] = rs(r?.binding[b]);
    f[`min.${b}`] = r ? String(r.limits[b][0]) : '';
    f[`max.${b}`] = r ? String(r.limits[b][1]) : '';
  }
  for (const x of FINISH) f[`finish.${x}`] = rs(r?.finish[x]);
  for (let n = 0; n < DISCOUNT_ROWS; n++) {
    f[`from.${n}`] = r?.discounts[n] ? String(r.discounts[n]!.from) : '';
    f[`percent.${n}`] = r?.discounts[n] ? String(r.discounts[n]!.percent) : '';
  }
  return f;
}

/** The form as rates, or each field's error. A blank price per page means that paper isn't offered with that inside. */
export function ratesFromForm(
  f: RatesForm,
): { ok: true; rates: PrintRates } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const money = (key: string, blankOk = false) => {
    const v = (f[key] ?? '').trim();
    if (!v && blankOk) return null;
    const p = parseRupeesToPaisa(v);
    if (p == null) errors[key] = blankOk ? 'Rupees, like 1.90, or blank' : 'Rupees, like 150';
    return p ?? 0;
  };
  const whole = (key: string) => {
    const v = (f[key] ?? '').trim();
    if (!/^\d{1,4}$/.test(v)) errors[key] = 'A whole number';
    return Number(v) || 0;
  };
  const perPage = { bw: {}, std: {}, prem: {} } as Record<string, Record<string, number | null>>;
  for (const [i, p] of COMBOS) perPage[i]![p] = money(`page.${i}.${p}`, true);
  const size = {} as Record<string, number>;
  for (const s of SIZES) {
    const v = (f[`size.${s}`] ?? '').trim();
    const m = /^(\d{1,2})(?:\.(\d{1,3}))?$/.exec(v);
    if (!m) errors[`size.${s}`] = 'A multiplier, like 1.08';
    size[s] = m ? Number(m[1]) * 1000 + Number((m[2] ?? '').padEnd(3, '0')) : 0;
  }
  const binding = {} as Record<string, number>;
  const limits = {} as Record<string, [number, number]>;
  for (const b of BINDS) {
    binding[b] = money(`binding.${b}`)!;
    limits[b] = [whole(`min.${b}`), whole(`max.${b}`)];
  }
  const finish = {} as Record<string, number>;
  for (const x of FINISH) finish[x] = money(`finish.${x}`)!;
  const discounts = [];
  for (let n = 0; n < DISCOUNT_ROWS; n++) {
    const from = (f[`from.${n}`] ?? '').trim();
    const percent = (f[`percent.${n}`] ?? '').trim();
    if (!from && !percent) continue;
    discounts.push({ from: whole(`from.${n}`), percent: whole(`percent.${n}`) });
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  const parsed = printRatesSchema.safeParse({ perPage, size, binding, finish, limits, discounts });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [group, key] = issue.path.map(String);
      const field =
        group === 'limits'
          ? `min.${key}`
          : group === 'discounts'
            ? `from.${key ?? 0}`
            : group === 'size'
              ? `size.${key}`
              : `${group}.${key}`;
      errors[field] ??= issue.message;
    }
    return { ok: false, errors };
  }
  return { ok: true, rates: parsed.data };
}

/**
 * A print job's PATCH from the job page's form. The price goes only when staff typed one (the calculator's quote is
 * never saved as final by accident, and asking for payment without one is the API's to refuse). On a move, the last
 * stage's message is dropped unless staff wrote a new one, so "fix your cover" doesn't linger on a later stage.
 */
export function jobUpdate(
  job: { status: string; message: string | null },
  status: string,
  form: { price: string; message: string; staffNote: string },
): { ok: true; body: Record<string, unknown> } | { ok: false; errors: Record<string, string> } {
  const price = form.price.trim();
  const finalPaisa = price ? parseRupeesToPaisa(price) : undefined;
  if (finalPaisa === null) return { ok: false, errors: { finalPaisa: 'Rupees, like 5,600' } };
  const message = form.message.trim();
  const moving = status !== job.status;
  return {
    ok: true,
    body: {
      status,
      ...(finalPaisa != null ? { finalPaisa } : {}),
      message: moving && message === (job.message ?? '') ? null : message || null,
      staffNote: form.staffNote,
    },
  };
}

const PK_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' });
const DAY_MS = 24 * 60 * 60 * 1000;

/** `today`, `yesterday`, `5 days ago`: Pakistan's days between then and now. */
export function sinceDay(iso: string, now: Date): string {
  const days = Math.round((Date.parse(PK_DAY.format(now)) - Date.parse(PK_DAY.format(new Date(iso)))) / DAY_MS);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

/**
 * A job's card on the board (design: admin/print-jobs.html): the book in a few words, and what its stage waits on.
 * Marked for attention: files sent and waiting for staff to check them (the sidebar's count).
 */
export function boardCard(j: StaffPrintJobCard, now: Date): { book: string; note: string; attention: boolean } {
  const size = PRINT_SIZES.find((s) => s.value === j.spec.size)?.label ?? j.spec.size;
  const binding = (BINDINGS.find((b) => b.value === j.spec.binding)?.label ?? j.spec.binding).toLowerCase();
  const book = `${size} ${binding} · ${j.spec.copies} ${j.spec.copies === 1 ? 'copy' : 'copies'}`;
  const since = sinceDay(j.updatedAt, now);
  switch (j.status) {
    case 'RECEIVED':
      return j.files.interior
        ? { book, note: `Files to check, sent ${since}`, attention: true }
        : { book, note: 'No file yet', attention: false };
    case 'NEEDS_FIX':
      return { book, note: `Asked for a new file ${since}`, attention: false };
    case 'AWAITING_PAYMENT':
      return { book, note: `${formatPKR(j.finalPaisa ?? j.quotedPaisa)} to pay, asked ${since}`, attention: false };
    case 'PRINTING':
      return { book, note: j.paidAt ? `Paid ${sinceDay(j.paidAt, now)}` : 'Printing', attention: false };
    case 'SHIPPED':
      return { book, note: j.message ?? `Sent ${since}`, attention: false };
    default:
      return { book, note: '', attention: false };
  }
}
