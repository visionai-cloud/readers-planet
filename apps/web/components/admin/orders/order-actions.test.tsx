import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderStep } from './order-actions';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

describe('OrderStep', () => {
  it('can’t be sent before the page’s script runs (it would put the reason in the address and do nothing)', () => {
    const html = renderToStaticMarkup(
      <OrderStep id="o1" path="cancel" body={() => ({})} button="Cancel order" pendingLabel="Cancelling…" />,
    );
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Cancel order<\/button>/);
  });
});
