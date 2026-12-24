import { describe, expect, it } from 'vitest';
import { checkoutFooterLinks, footerLinks, helpLink, policyLinks, publishedHelpHref } from './site-links';

describe('footerLinks', () => {
  it('links only the store’s own pages until staff publish help pages', () => {
    const { phone, columns } = footerLinks([], { print: true });
    expect(phone.map((l) => l.label)).toEqual([
      'Delivery and charges',
      'Track your order',
      'Request a book',
      'Print on demand',
    ]);
    expect(columns.map((c) => c.title)).toEqual(['Shop', 'Help', 'Services']);
    // Desktop's way to the authors (phones have it in the menu).
    expect(columns[0]!.links).toContainEqual({ label: 'Authors A–Z', href: '/authors' });
  });

  it('leaves print on demand out until it is open', () => {
    const { phone, columns } = footerLinks([], { print: false });
    expect(phone.map((l) => l.label)).not.toContain('Print on demand');
    expect(columns.find((c) => c.title === 'Services')?.links).toEqual([
      { label: 'Request a book', href: '/request-a-book' },
    ]);
  });

  it('adds each published page where the design puts it, under the title staff gave it', () => {
    const { phone, columns } = footerLinks(
      [
        { slug: 'about', title: 'About us' },
        { slug: 'returns', title: 'Returns and refunds' },
        { slug: 'privacy', title: 'Privacy policy' },
      ],
      { print: true },
    );
    expect(phone.slice(0, 2)).toEqual([
      { label: 'About us', href: '/help/about' },
      { label: 'Delivery and charges', href: '/delivery' },
    ]);
    expect(phone.map((l) => l.label)).toContain('Returns and refunds');
    const legal = columns.find((c) => c.title === 'Legal');
    expect(legal?.links).toEqual([
      { label: 'Privacy policy', href: '/help/privacy' },
      { label: 'Refund policy', href: '/help/returns' },
    ]);
    expect(columns.find((c) => c.title === 'About')?.links).toEqual([{ label: 'About us', href: '/help/about' }]);
  });
});

describe('helpLink', () => {
  it('points Help at the FAQ, else the contact page, else nowhere', () => {
    expect(helpLink([])).toBeNull();
    expect(helpLink([{ slug: 'contact', title: 'Contact us' }])).toBe('/help/contact');
    expect(
      helpLink([
        { slug: 'contact', title: 'Contact us' },
        { slug: 'faq', title: 'FAQ' },
      ]),
    ).toBe('/help/faq');
  });
});

describe('policyLinks (checkout’s terms line)', () => {
  it('links the terms and the returns policy once each is published, and nothing before', () => {
    expect(policyLinks([])).toEqual([]);
    expect(
      policyLinks([
        { slug: 'returns', title: 'Returns and refunds' },
        { slug: 'faq', title: 'FAQ' },
        { slug: 'terms', title: 'Terms and conditions' },
      ]),
    ).toEqual([
      { label: 'terms', href: '/help/terms' },
      { label: 'returns policy', href: '/help/returns' },
    ]);
    expect(policyLinks([{ slug: 'returns', title: 'Returns' }])).toEqual([
      { label: 'returns policy', href: '/help/returns' },
    ]);
  });
});

describe('publishedHelpHref', () => {
  it('gives a help page’s address once it is published, else null', () => {
    expect(publishedHelpHref([{ slug: 'returns', title: 'Returns' }], 'returns')).toBe('/help/returns');
    expect(publishedHelpHref([{ slug: 'faq', title: 'FAQ' }], 'returns')).toBeNull();
  });
});

describe('checkoutFooterLinks (checkout’s own footer)', () => {
  it('links returns and privacy once published, and delivery always', () => {
    expect(checkoutFooterLinks([])).toEqual([{ label: 'Delivery and charges', href: '/delivery' }]);
    expect(
      checkoutFooterLinks([
        { slug: 'privacy', title: 'Privacy' },
        { slug: 'returns', title: 'Returns' },
      ] as Parameters<typeof checkoutFooterLinks>[0]),
    ).toEqual([
      { label: 'Returns and refunds', href: '/help/returns' },
      { label: 'Delivery and charges', href: '/delivery' },
      { label: 'Privacy', href: '/help/privacy' },
    ]);
  });
});
