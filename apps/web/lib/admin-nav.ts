// The admin's sidebar (design/admin/assets/admin.js): its groups, links and the counts beside them.

export interface AdminCounts {
  toConfirm: number;
  toVerify: number;
  toShip: number;
  newRequests: number;
  /** Print jobs whose files wait to be checked. */
  printToCheck: number;
  /** Customers' reviews waiting to be checked before they show. */
  reviewsToCheck: number;
  /** Customers to tell now: a book back in stock or cheaper, a new book by an author they follow. */
  alertsDue: number;
}

export interface AdminLink {
  href: string;
  label: string;
  icon: string;
  count?: number;
}

export function adminNav(counts: AdminCounts | null): { title: string; links: AdminLink[] }[] {
  return [
    { title: 'Overview', links: [{ href: '/admin', label: 'Dashboard', icon: 'home' }] },
    {
      title: 'Orders',
      links: [
        { href: '/admin/orders?view=all', label: 'All orders', icon: 'list' },
        { href: '/admin/orders', label: 'COD confirmation', icon: 'phone', count: counts?.toConfirm },
        { href: '/admin/orders?view=to-verify', label: 'Payment checks', icon: 'receipt', count: counts?.toVerify },
        { href: '/admin/orders?view=to-ship', label: 'To ship', icon: 'truck', count: counts?.toShip },
      ],
    },
    {
      title: 'Catalog',
      links: [
        { href: '/admin/books', label: 'Books and editions', icon: 'book' },
        { href: '/admin/categories', label: 'Categories', icon: 'grid' },
        { href: '/admin/authors', label: 'Authors', icon: 'pen' },
        { href: '/admin/publishers', label: 'Publishers', icon: 'building' },
        { href: '/admin/suppliers', label: 'Suppliers', icon: 'package' },
        { href: '/admin/books/import', label: 'Import (CSV / ISBN)', icon: 'upload' },
      ],
    },
    {
      title: 'Print on demand',
      links: [
        { href: '/admin/print', label: 'Print jobs', icon: 'printer', count: counts?.printToCheck },
        { href: '/admin/print/rates', label: 'Print rates', icon: 'calculator' },
      ],
    },
    {
      title: 'Customers',
      links: [
        { href: '/admin/customers', label: 'Customers', icon: 'users' },
        { href: '/admin/reviews', label: 'Reviews', icon: 'star', count: counts?.reviewsToCheck },
        { href: '/admin/alerts', label: 'Alerts to send', icon: 'bell', count: counts?.alertsDue },
        { href: '/admin/requests', label: 'Book requests', icon: 'inbox', count: counts?.newRequests },
      ],
    },
    {
      title: 'Storefront',
      links: [
        { href: '/admin/discounts', label: 'Discounts', icon: 'tag' },
        { href: '/admin/pages', label: 'Help pages', icon: 'file' },
        { href: '/admin/social', label: 'Social posts', icon: 'image' },
        { href: '/admin/settings', label: 'Store details', icon: 'settings' },
      ],
    },
    {
      title: 'Operations',
      links: [
        { href: '/admin/delivery-zones', label: 'Delivery zones', icon: 'map' },
        { href: '/admin/bank-accounts', label: 'Bank accounts', icon: 'bank' },
        { href: '/admin/reports', label: 'Reports', icon: 'chart' },
      ],
    },
  ];
}

/**
 * Whether a sidebar link is the page shown. The order queues share a path and differ by `view`; Books and editions
 * covers a book's own pages, but not the import, which has its own link.
 */
export function isCurrentLink(href: string, path: string, view: string | null): boolean {
  const [base, query] = href.split('?');
  if (base === '/admin') return path === '/admin';
  if (base === '/admin/orders') {
    if (path !== base && !path.startsWith(`${base}/`)) return false;
    if (path !== base) return query === 'view=all';
    const linkView = new URLSearchParams(query ?? '').get('view') ?? 'to-confirm';
    return linkView === (view ?? 'to-confirm');
  }
  if (base === '/admin/books' && path.startsWith('/admin/books/import')) return false;
  if (base === '/admin/print' && path.startsWith('/admin/print/rates')) return false;
  return path === base || path.startsWith(`${base}/`);
}
