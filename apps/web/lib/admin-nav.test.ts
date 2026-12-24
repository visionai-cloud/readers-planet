import { describe, expect, it } from 'vitest';
import { adminNav, isCurrentLink } from './admin-nav';

describe('adminNav', () => {
  it('groups the sections as the design does, with counts where there is work waiting', () => {
    const nav = adminNav({
      toConfirm: 6,
      toVerify: 0,
      toShip: 2,
      newRequests: 3,
      printToCheck: 1,
      reviewsToCheck: 4,
      alertsDue: 5,
    });
    expect(nav.map((g) => g.title)).toEqual([
      'Overview',
      'Orders',
      'Catalog',
      'Print on demand',
      'Customers',
      'Storefront',
      'Operations',
    ]);
    const orders = nav.find((g) => g.title === 'Orders')!.links;
    expect(orders.map((l) => [l.label, l.count])).toEqual([
      ['All orders', undefined],
      ['COD confirmation', 6],
      ['Payment checks', 0],
      ['To ship', 2],
    ]);
    expect(adminNav(null)[1]!.links[1]!.count).toBeUndefined();
    const customers = nav.find((g) => g.title === 'Customers')!.links;
    // Reviews to check and alerts to send sit with the customers they come from (design: admin.js).
    expect(customers.map((l) => [l.href, l.count])).toEqual([
      ['/admin/customers', undefined],
      ['/admin/reviews', 4],
      ['/admin/alerts', 5],
      ['/admin/requests', 3],
    ]);
    // Suppliers (staff only, not in the design) sit with the other lists the book editor picks from.
    expect(nav.find((g) => g.title === 'Catalog')!.links.map((l) => l.href)).toEqual([
      '/admin/books',
      '/admin/categories',
      '/admin/authors',
      '/admin/publishers',
      '/admin/suppliers',
      '/admin/books/import',
    ]);
    // Discount codes sit with the rest of the store's selling (design: promotions.html).
    // Reports sit with the shop's running (design: the admin shell's Operations).
    expect(nav.find((g) => g.title === 'Operations')!.links.map((l) => l.href)).toContain('/admin/reports');
    expect(nav.find((g) => g.title === 'Storefront')!.links.map((l) => l.href)).toEqual([
      '/admin/discounts',
      '/admin/pages',
      '/admin/social',
      '/admin/settings',
    ]);
  });
});

describe('isCurrentLink', () => {
  it('tells the order queues apart by view, and an order’s own page belongs to All orders', () => {
    expect(isCurrentLink('/admin/orders', '/admin/orders', null)).toBe(true);
    expect(isCurrentLink('/admin/orders', '/admin/orders', 'to-verify')).toBe(false);
    expect(isCurrentLink('/admin/orders?view=to-verify', '/admin/orders', 'to-verify')).toBe(true);
    expect(isCurrentLink('/admin/orders?view=all', '/admin/orders/123', null)).toBe(true);
    expect(isCurrentLink('/admin/orders', '/admin/orders/123', null)).toBe(false);
  });

  it('marks a section for its own pages, the dashboard only for itself, and the import apart from the books', () => {
    expect(isCurrentLink('/admin', '/admin', null)).toBe(true);
    expect(isCurrentLink('/admin', '/admin/books', null)).toBe(false);
    expect(isCurrentLink('/admin/books', '/admin/books/abc', null)).toBe(true);
    expect(isCurrentLink('/admin/books', '/admin/books/import', null)).toBe(false);
    expect(isCurrentLink('/admin/books/import', '/admin/books/import', null)).toBe(true);
    expect(isCurrentLink('/admin/print', '/admin/print/rates', null)).toBe(false);
    expect(isCurrentLink('/admin/print', '/admin/print/abc', null)).toBe(true);
  });
});
