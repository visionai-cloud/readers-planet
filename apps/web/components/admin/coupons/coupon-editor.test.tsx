import type { AdminCoupon } from '@rp/shared/coupons';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CouponEditor } from './coupon-editor';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const coupon = (over: Partial<AdminCoupon>): AdminCoupon => ({
  id: 'c1',
  code: 'SAVE10',
  kind: 'PERCENT',
  percentOff: 10,
  amountOffPaisa: null,
  minOrderPaisa: 0,
  category: null,
  startsOn: null,
  endsOn: null,
  usageLimit: null,
  perCustomerLimit: null,
  isActive: true,
  used: 0,
  hasOrders: false,
  status: 'active',
  offer: '10% off',
  ...over,
});
const html = (c: AdminCoupon) => renderToStaticMarkup(<CouponEditor coupon={c} categories={[]} />);

describe('CouponEditor', () => {
  it('offers Remove only for a code no order ever used, cancelled ones included', () => {
    expect(html(coupon({}))).toContain('Remove code');
    // Its only order was cancelled: used 0, but it has an order.
    const cancelled = html(coupon({ used: 0, hasOrders: true }));
    expect(cancelled).not.toContain('Remove code');
    expect(cancelled).toContain('Orders have used it');
  });

  it('keeps a used code’s name: orders show it', () => {
    expect(html(coupon({ hasOrders: true }))).toMatch(/<input[^>]*id="coupon-code"[^>]*readOnly=""/);
    expect(html(coupon({}))).not.toMatch(/<input[^>]*id="coupon-code"[^>]*readOnly=""/);
  });
});
