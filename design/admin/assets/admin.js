/* Readers Planet admin mockups: builds the shared sidebar and top bar, plus small helpers for tables.
   Works from file:// (no fetch). Each page sets <body data-page="..."> and calls RP.shell(). */
(function () {
  const icon = (d) => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const I = {
    home: icon('<path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/>'),
    orders: icon('<path d="M5 7h14l-1.2 13H6.2L5 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>'),
    phone: icon('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
    cash: icon('<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>'),
    ret: icon('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
    book: icon('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>'),
    tree: icon('<path d="M6 3v18"/><path d="M6 8h6"/><path d="M6 16h6"/><rect x="12" y="5" width="8" height="6" rx="1"/><rect x="12" y="13" width="8" height="6" rx="1"/>'),
    pen: icon('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    upload: icon('<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>'),
    print: icon('<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>'),
    rate: icon('<path d="M4 19h16"/><path d="M7 15l4-4 3 3 5-6"/>'),
    users: icon('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.8-3.5 3.2-5.5 6-5.5s5.2 2 6 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.6c1.6.8 2.6 2.6 3 5.4"/>'),
    star: icon('<path d="M12 4l2.5 5.2 5.5.8-4 3.9.9 5.6L12 16.9 7.1 19.5 8 13.9 4 10l5.5-.8z"/>'),
    shelf: icon('<path d="M3 20h18"/><path d="M5 20V8h3v12M10 20V5h3v15M15 20l2-11 3 .6-2 10.4"/>'),
    tagi: icon('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>'),
    truck: icon('<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.5"/><circle cx="17" cy="17.5" r="1.5"/>'),
    chart: icon('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    gear: icon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    search: icon('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>')
  };
  const NAV = [
    { g: 'Overview', items: [['dashboard', 'Dashboard', 'index.html', I.home]] },
    { g: 'Orders', items: [['orders', 'All orders', 'orders.html', I.orders], ['cod', 'COD confirmation', 'cod-queue.html', I.phone, '12'], ['payments', 'Payment checks', 'payments.html', I.cash, '5'], ['returns', 'Returns and refunds', 'orders.html#returns', I.ret, '2']] },
    { g: 'Catalog', items: [['books', 'Books and editions', 'books.html', I.book], ['categories', 'Categories', 'categories.html', I.tree], ['authors', 'Authors and publishers', 'authors.html', I.pen], ['import', 'Import (CSV / ISBN)', 'books.html#import', I.upload]] },
    { g: 'Print on demand', items: [['print', 'Print jobs', 'print-jobs.html', I.print, '3', 'bad'], ['printrates', 'Print rates', 'settings.html#print', I.rate]] },
    { g: 'Customers', items: [['customers', 'Customers', 'customers.html', I.users], ['reviews', 'Reviews', 'reviews.html', I.star, '8']] },
    { g: 'Storefront', items: [['merch', 'Homepage shelves', 'merchandising.html', I.shelf], ['promos', 'Discounts and offers', 'promotions.html', I.tagi]] },
    { g: 'Operations', items: [['shipping', 'Delivery and couriers', 'shipping.html', I.truck], ['reports', 'Reports', 'reports.html', I.chart], ['settings', 'Settings and staff', 'settings.html', I.gear]] }
  ];
  const RP = {
    I,
    money: (n) => 'Rs ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','),
    pill: (cls, text) => '<span class="pill ' + cls + '">' + text + '</span>',
    cover: (bg, lg) => '<span class="cover' + (lg ? ' lg' : '') + '" style="background:' + bg + '"></span>',
    shell() {
      const page = document.body.dataset.page;
      const side = document.getElementById('side');
      side.innerHTML =
        '<a class="brand" href="index.html"><svg width="30" height="30" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="11" fill="#F2B33D"/><ellipse cx="18" cy="18" rx="17" ry="6" fill="none" stroke="#FFFFFF" stroke-width="2.2" transform="rotate(-20 18 18)"/></svg><span><b>Readers Planet</b><small>Admin</small></span></a>' +
        '<nav aria-label="Admin">' + NAV.map((sec) => '<div class="group"><span>' + sec.g + '</span>' + sec.items.map(([id, label, href, ic, badge, bcls]) =>
          '<a class="item" href="' + href + '"' + (id === page ? ' aria-current="page"' : '') + '>' + ic + '<span>' + label + '</span>' + (badge ? '<span class="badge ' + (bcls || '') + '">' + badge + '</span>' : '') + '</a>').join('') + '</div>').join('') + '</nav>' +
        '<div class="foot"><span class="avatar">SA</span><span>Sana A.<br><span style="font-size:12px;color:#8A93A6">Store manager</span></span></div>';
      const top = document.getElementById('top');
      top.innerHTML =
        '<button type="button" class="menu-btn" aria-label="Open navigation" aria-expanded="false" aria-controls="side"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>' +
        '<label class="search"><span class="sr">Search admin</span>' + I.search.replace('<svg', '<svg style="position:absolute;left:11px;top:10px"') + '<input type="search" placeholder="Search orders, books, ISBN, customers, phone numbers"></label>' +
        '<div class="right"><a class="btn sm" href="#storefront">View store</a><span class="muted date">Mon 16 Dec</span></div>';
      // Phones: the sidebar becomes a drawer opened from the top bar.
      const app = document.querySelector('.app'), btn = top.querySelector('.menu-btn');
      const scrim = document.createElement('div'); scrim.className = 'navscrim'; app.appendChild(scrim);
      const setNav = (open) => { app.classList.toggle('nav-open', open); btn.setAttribute('aria-expanded', String(open)); if (open) side.querySelector('a').focus(); };
      btn.addEventListener('click', () => setNav(!app.classList.contains('nav-open')));
      scrim.addEventListener('click', () => setNav(false));
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && app.classList.contains('nav-open')) { setNav(false); btn.focus(); } });
    },
    /* cols: [{label, key | html(row), cls}] */
    table(el, cols, rows, opts) {
      opts = opts || {};
      const head = (opts.select ? '<th class="cb"><input type="checkbox" aria-label="Select all"></th>' : '') + cols.map((c) => '<th class="' + (c.cls || '') + '">' + c.label + '</th>').join('');
      const body = rows.map((r, i) => '<tr' + (r._sel ? ' class="sel"' : '') + '>' + (opts.select ? '<td class="cb"><input type="checkbox" aria-label="Select row ' + (i + 1) + '"' + (r._sel ? ' checked' : '') + '></td>' : '') +
        cols.map((c) => '<td class="' + (c.cls || '') + '" data-label="' + c.label + '">' + '<div class="c">' + (c.html ? c.html(r) : (r[c.key] ?? '')) + '</div></td>').join('') + '</tr>').join('');
      (typeof el === 'string' ? document.querySelector(el) : el).innerHTML = '<div class="tablewrap"><table class="t"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>';
    }
  };
  window.RP = RP;
})();
