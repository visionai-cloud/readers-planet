import { orderRequestSchema } from '@rp/shared/checkout';

const DETAILS = orderRequestSchema.pick({ phone: true, customerName: true, email: true });
const ADDRESS = orderRequestSchema.pick({ city: true, area: true, line1: true });

type StepFields = Record<'phone' | 'customerName' | 'email' | 'city' | 'area' | 'line1', string>;

/**
 * Which of checkout's steps are filled in, by the order's own rules: their numbers become ticks. A way to pay is always
 * chosen, so payment is done when the rest is; not while the shop can't deliver there (`delivers`) or be paid
 * (`payable`).
 */
export function stepsDone(
  { phone, customerName, email, city, area, line1 }: StepFields,
  { delivers, payable }: { delivers: boolean; payable: boolean },
) {
  const details = DETAILS.safeParse({ phone, customerName, email }).success;
  const address = delivers && ADDRESS.safeParse({ city, area, line1 }).success;
  return { details, address, payment: details && address && payable };
}
