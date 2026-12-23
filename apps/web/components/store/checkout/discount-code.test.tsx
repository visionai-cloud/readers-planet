import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DiscountCode } from './discount-code';

describe('DiscountCode', () => {
  // At checkout the box sits inside the checkout form: a form of its own would be nested, and Apply would place the
  // order too.
  it('has no form of its own', () => {
    const html = renderToStaticMarkup(<DiscountCode quote={undefined} code={null} setCode={() => {}} />);
    expect(html).not.toContain('<form');
    expect(html).toMatch(/<button[^>]*type="button"[^>]*>Apply<\/button>/);
  });
});
