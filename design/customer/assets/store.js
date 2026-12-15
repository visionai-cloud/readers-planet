/* Readers Planet storefront mockups: shared sample data and helpers.
   Works from file:// (no fetch). All prices, ratings and counts are SAMPLE data; [brackets] are store facts still to come from the client. */
(function () {
  const ic = {
    menu: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    user: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    cart: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11h11l2-8H6.2"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/></svg>',
    search: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    back: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    close: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    chev: '<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    filter: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
    check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    wa: '<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>',
    logo: '<svg width="30" height="30" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="11" fill="#F2B33D"/><ellipse cx="18" cy="18" rx="17" ry="6" fill="none" stroke="#172033" stroke-width="2.2" transform="rotate(-20 18 18)"/></svg>',
    star: '★'
  };

  const rs = (n) => 'Rs ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const STOCK = {
    in: ['', 'In stock', 'Add to cart'],
    order: ['order', 'On order, [2–3] weeks', 'Order now'],
    pre: ['pre', 'Pre-order, out [date]', 'Pre-order'],
    out: ['out', 'Out of stock', 'Notify me']
  };

  // Sample catalog. Covers are flat colour placeholders, not real artwork.
  const B = {
    atomic: { title: 'Atomic Habits', author: 'James Clear', price: 1095, was: 1460, bg: '#E9C46A', fg: '#1E2A38', rating: 4.8, reviews: 126 },
    money: { title: 'The Psychology of Money', author: 'Morgan Housel', price: 1350, bg: '#3D2C4E', fg: '#F1E4F3', rating: 4.8, reviews: 112 },
    homefire: { title: 'Home Fire', author: 'Kamila Shamsie', price: 2250, bg: '#1F3A5F', fg: '#F4EBD9' },
    klara: { title: 'Klara and the Sun', author: 'Kazuo Ishiguro', price: 3685, was: 4095, bg: '#C8553D', fg: '#FFF6E8' },
    sapiens: { title: 'Sapiens', author: 'Yuval Noah Harari', price: 2450, was: 2795, bg: '#2E5E4E', fg: '#EFE7D3' },
    exitwest: { title: 'Exit West', author: 'Mohsin Hamid', price: 1800, bg: '#F1E9DA', fg: '#2B2B2B' },
    peer: { title: 'Peer-e-Kamil', urdu: 'پیرِ کامل', author: 'Umera Ahmed', price: 1200, bg: '#C8553D', fg: '#FFF6E8', rating: 4.9, reviews: 204 },
    aab: { title: 'Aab-e-Hayat', urdu: 'آبِ حیات', author: 'Umera Ahmed', price: 1800, bg: '#2E5E4E', fg: '#EFE7D3', rating: 4.8, reviews: 96 },
    namal: { title: 'Namal', urdu: 'نمل', author: 'Nimra Ahmed', price: 2400, bg: '#8C2F39', fg: '#FBE9E7' },
    raja: { title: 'Raja Gidh', urdu: 'راجہ گدھ', author: 'Bano Qudsia', price: 1100, bg: '#264653', fg: '#E9F1F2' },
    udaas: { title: 'Udaas Naslain', urdu: 'اداس نسلیں', author: 'Abdullah Hussain', price: 1350, bg: '#D4A373', fg: '#2A1E14', stock: 'order' },
    deep: { title: 'Deep Work', author: 'Cal Newport', price: 1450, bg: '#264653', fg: '#E9F1F2', rating: 4.6, reviews: 40 },
    ikigai: { title: 'Ikigai', author: 'Héctor García', price: 1150, bg: '#C8553D', fg: '#FFF6E8', rating: 4.5, reviews: 61 },
    power: { title: 'The Power of Habit', author: 'Charles Duhigg', price: 1600, was: 1850, bg: '#5B7553', fg: '#F3F1E7' },
    thinking: { title: 'Thinking, Fast and Slow', author: 'Daniel Kahneman', price: 2650, bg: '#1F3A5F', fg: '#F4EBD9', stock: 'order' },
    alchemist: { title: 'The Alchemist', author: 'Paulo Coelho', price: 995, bg: '#E9C46A', fg: '#1E2A38', stock: 'pre' },
    kite: { title: 'The Kite Runner', author: 'Khaled Hosseini', price: 1500, bg: '#1B1B1E', fg: '#F2C14E' },
    burnt: { title: 'Burnt Shadows', author: 'Kamila Shamsie', price: 1950, bg: '#A8C5DA', fg: '#12263A', stock: 'out' }
  };

  const RP = {
    ic, rs, esc, B, STOCK,

    cover(b, cls) {
      return '<div class="cover ' + (cls || '') + '" style="background:' + b.bg + ';color:' + b.fg + '">' +
        (b.urdu ? '<span class="u" lang="ur">' + b.urdu + '</span>' : '<span class="t">' + esc(b.title) + '</span>') +
        '<span class="a">' + esc(b.author) + '</span></div>';
    },

    card(b, opts) {
      const st = STOCK[b.stock || 'in'];
      const href = (opts && opts.href) || 'm-product.html';
      return '<article class="bk">' +
        '<a class="cv" href="' + href + '" aria-label="' + esc(b.title) + ' by ' + esc(b.author) + '">' + RP.cover(b) + '</a>' +
        '<div class="shelf-line" aria-hidden="true"></div>' +
        '<div class="meta"><a class="title clamp" href="' + href + '">' + esc(b.title) + '</a>' +
        '<span class="by">' + esc(b.author) + '</span>' +
        (b.rating ? '<span style="font-size:12px;color:var(--ink-2)"><span style="color:#C98A0B" aria-hidden="true">★</span> ' + b.rating + ' <span class="muted">(' + b.reviews + ')</span></span>' : '') +
        '<span class="row" style="gap:0 6px"><span class="price">' + rs(b.price) + '</span>' + (b.was ? '<span class="off">−' + Math.round((1 - b.price / b.was) * 100) + '%</span>' : '') + '</span>' +
        '<span class="stock ' + st[0] + '">' + st[1] + '</span>' +
        '<button type="button" class="btn' + (b.stock === 'out' ? ' ghost' : '') + '" data-add="' + esc(b.title) + '"' + (b.stock === 'out' ? ' style="border-color:var(--line-strong)"' : '') + '>' + st[2] + '</button></div></article>';
    },

    shelf(title, books, urdu) {
      return '<section class="shelf"><div class="head"><div class="row" style="gap:10px;flex-wrap:nowrap;min-width:0"><h2>' + title + '</h2>' +
        (urdu ? '<span class="urdu muted" lang="ur" style="font-size:16px">' + urdu + '</span>' : '') +
        '</div><a class="link" href="m-category.html">View all</a></div>' +
        '<div class="rail noscroll"><div>' + books.map((b) => RP.card(b)).join('') + '</div></div></section>';
    },

    // Header: full (logo + search) or back bar with a title.
    header(opts) {
      opts = opts || {};
      const cart = '<a class="icon-btn" id="cartBtn" href="m-cart.html" aria-label="Cart, ' + (opts.cart == null ? 2 : opts.cart) + ' items">' + ic.cart + '<span>Cart</span>' +
        ((opts.cart == null ? 2 : opts.cart) ? '<span class="count" id="cartCount">' + (opts.cart == null ? 2 : opts.cart) + '</span>' : '') + '</a>';
      let h;
      if (opts.title) {
        h = '<header class="hdr"><div class="back-bar"><a class="icon-btn" href="' + (opts.back || 'm-home.html') + '" aria-label="Back">' + ic.back + '</a><h1>' + opts.title + '</h1>' +
          (opts.noCart ? '' : '<a class="icon-btn" href="m-search.html" aria-label="Search">' + ic.search + '</a>' + cart) + '</div></header>';
      } else {
        h = (opts.strip === false ? '' : '<div class="strip"><span>Cash on delivery across Pakistan</span><a href="m-track.html">Track order</a></div>') +
          '<header class="hdr"><div class="bar">' +
          '<a class="icon-btn" href="m-home.html#menu" aria-label="Open menu" data-open="menu">' + ic.menu + '<span>Menu</span></a>' +
          '<a class="logo" href="m-home.html">' + ic.logo + '<span>Readers Planet</span></a>' +
          '<a class="icon-btn" href="m-signin.html" aria-label="Sign in">' + ic.user + '<span>Sign in</span></a>' + cart + '</div>' +
          (opts.search === false ? '' : '<form class="search" role="search" action="m-search.html"><label class="sr" for="q">Search books</label><div class="sgroup"><input id="q" name="q" type="search" placeholder="Title, author, ISBN or publisher" value="' + esc(opts.q || '') + '"><button type="submit" aria-label="Search">' + ic.search + '</button></div></form>') +
          '</header>';
      }
      document.getElementById('hdr').outerHTML = h;
    },

    footer() {
      const links = ['About us', 'Contact us', 'Delivery and charges', 'Payment methods', 'Track your order', 'Returns and refunds', 'Cancel an order', 'Request a book', 'Print on demand', 'FAQ', 'Privacy policy', 'Terms and conditions', 'Careers'];
      document.getElementById('ftr').outerHTML = '<footer class="ftr"><span style="font-family:var(--serif);font-size:20px;font-weight:700">Readers Planet</span>' +
        '<nav class="links" aria-label="Help and policies">' + links.map((l) => '<a href="#' + l.toLowerCase().replace(/[^a-z]+/g, '-') + '">' + l + '</a>').join('') + '</nav>' +
        '<div style="padding-top:16px;border-top:1px solid rgba(255,255,255,.14);display:flex;flex-direction:column;gap:6px"><small>WhatsApp [03xx-xxxxxxx] · [Mon–Sat, 10 am – 7 pm]</small><small>Pay by cash on delivery, JazzCash, Easypaisa or bank transfer</small><small>© 2027 Readers Planet · [Legal name] · NTN [NTN]</small></div></footer>';
    },

    // Two-tap category menu: tap a top category, then pick a subcategory (or "All …").
    menu() {
      const C = [
        ['Fiction', '', 4120, ['Literary fiction', 'Classics', 'Crime and thrillers', 'Fantasy', 'Science fiction', 'Romance', 'Historical fiction', 'Pakistani writing in English', 'Short stories', 'Graphic novels']],
        ['Urdu books', 'اردو کتب', 3480, ['Novels', 'Afsanay (short stories)', 'Shayari (poetry)', 'Digest novels', 'Translations into Urdu', 'Biography', 'Humour', 'Travelogues']],
        ['Non-fiction', '', 2950, ['Self-help', 'Business and money', 'History', 'Politics and current affairs', 'Biography and memoir', 'Science', 'Psychology', 'Philosophy']],
        ['Children', '', 1610, ['Ages 0–3', 'Ages 4–7', 'Ages 8–12', 'Teens', 'Urdu for children', 'Activity and colouring']],
        ['Exam and academic', '', 1240, ['CSS and PMS', 'MDCAT and ECAT', 'O and A levels', 'Class 1–12', 'University', 'Dictionaries']],
        ['Islamic', '', 860, ['Quran and tafseer', 'Hadith', 'Seerah', 'Islamic history', 'For children']],
        ['Stationery and gifts', '', 310, ['Notebooks', 'Bookmarks', 'Gift cards', 'Book sets']]
      ];
      const lvl1 = C.map(([n, u, c], i) => '<li><button type="button" data-cat="' + i + '"><span class="grow"><b style="font-weight:700">' + n + '</b>' + (u ? ' <span class="urdu muted" lang="ur" style="font-size:14px">' + u + '</span>' : '') + '</span><span class="n">' + c.toLocaleString('en') + '</span>' + ic.chev + '</button></li>').join('');
      const d = document.createElement('div');
      d.className = 'overlay'; d.id = 'menu';
      d.innerHTML = '<div class="scrim"></div><nav class="drawer" aria-label="Categories" role="dialog" aria-modal="true">' +
        '<div class="spread" style="padding:6px 4px 6px var(--gutter);border-bottom:1px solid var(--line)"><span style="font-weight:800">Browse</span><button class="icon-btn" type="button" data-close aria-label="Close menu">' + ic.close + '</button></div>' +
        '<div style="position:relative;flex:1;overflow:hidden"><div id="m1" style="position:absolute;inset:0;overflow-y:auto;transition:transform .4s var(--spring)">' +
        '<div style="padding:12px var(--gutter)"><a class="btn primary block" href="m-category.html">New releases and bestsellers</a></div>' +
        '<ul class="list">' + lvl1 + '</ul>' +
        '<ul class="list" style="margin-top:12px"><li><a href="m-author.html"><span class="grow">Authors A–Z</span>' + ic.chev + '</a></li><li><a href="m-print.html"><span class="grow">Print on demand</span><span class="tag warn">New</span>' + ic.chev + '</a></li><li><a href="#request"><span class="grow">Request a book</span>' + ic.chev + '</a></li><li><a href="m-track.html"><span class="grow">Track your order</span>' + ic.chev + '</a></li></ul>' +
        '<p class="hint" style="padding:16px var(--gutter)">Category counts are sample numbers.</p></div>' +
        '<div id="m2" style="position:absolute;inset:0;overflow-y:auto;background:var(--surface);transform:translateX(102%);transition:transform .4s var(--spring)"></div></div></nav>';
      document.body.appendChild(d);
      const m1 = d.querySelector('#m1'), m2 = d.querySelector('#m2');
      m2.inert = true;
      d.addEventListener('click', (e) => {
        const b = e.target.closest('[data-cat]');
        if (b) {
          const [n, u, c, subs] = C[b.dataset.cat];
          m2.innerHTML = '<button type="button" class="btn ghost" data-up style="margin:6px 4px;padding:0 12px">' + ic.back + ' All categories</button>' +
            '<h2 style="padding:0 var(--gutter) 10px;font-size:22px">' + n + (u ? ' <span class="urdu muted" lang="ur" style="font-size:16px">' + u + '</span>' : '') + '</h2>' +
            '<ul class="list"><li><a href="m-category.html"><span class="grow"><b>All ' + n.toLowerCase() + '</b></span><span class="n">' + c.toLocaleString('en') + '</span>' + ic.chev + '</a></li>' +
            subs.map((s, i) => '<li><a href="m-category.html"><span class="grow">' + s + '</span><span class="n">' + Math.max(12, Math.round(c / (i + 3))).toLocaleString('en') + '</span>' + ic.chev + '</a></li>').join('') + '</ul>';
          m1.style.transform = 'translateX(-30%)'; m1.inert = true; m2.inert = false; m2.style.transform = 'none';
          setTimeout(() => m2.querySelector('[data-up]').focus({ preventScroll: true }), 60);
        }
        if (e.target.closest('[data-up]')) { m1.style.transform = ''; m1.inert = false; m2.inert = true; m2.style.transform = 'translateX(102%)'; m1.querySelector('[data-cat="0"]').focus({ preventScroll: true }); }
      });
    },

    // Floating WhatsApp button with a message prefilled for the page the shopper is on.
    fab(context) {
      const msg = 'Hi Readers Planet, ' + (context || 'I have a question') + ': ';
      const a = document.createElement('a');
      a.className = 'wa-fab'; a.href = 'https://wa.me/92XXXXXXXXXX?text=' + encodeURIComponent(msg);
      a.setAttribute('aria-label', 'Chat with us on WhatsApp'); a.innerHTML = ic.wa;
      document.body.appendChild(a);
    },

    toast(html) {
      let t = document.getElementById('toast');
      if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
      t.innerHTML = html; t.classList.add('show');
      clearTimeout(RP._tt); RP._tt = setTimeout(() => t.classList.remove('show'), 3200);
    },

    // Sheets and drawers: <div class="overlay" id="x"><div class="scrim"></div><div class="sheet" role="dialog">…</div></div>
    open(id) {
      const o = document.getElementById(id); if (!o) return;
      RP._last = document.activeElement; o.classList.add('is-open'); o.removeAttribute('inert');
      const f = o.querySelector('[autofocus], button, a, input'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 60);
      document.documentElement.style.overflow = 'hidden';
    },
    close(id) {
      const o = document.getElementById(id); if (!o) return;
      o.classList.remove('is-open'); o.setAttribute('inert', '');
      document.documentElement.style.overflow = '';
      if (RP._last) RP._last.focus({ preventScroll: true });
    },

    bindCommon() {
      document.addEventListener('click', (e) => {
        const add = e.target.closest('[data-add]');
        if (add && !add.classList.contains('done')) {
          if (add.textContent.trim() === 'Notify me') { add.textContent = 'We’ll WhatsApp you'; add.classList.add('done'); return; }
          const label = add.textContent; add.innerHTML = ic.check + ' Added'; add.classList.add('done');
          const c = document.getElementById('cartCount'), btn = document.getElementById('cartBtn');
          if (c) { c.textContent = Number(c.textContent) + 1; btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump'); btn.setAttribute('aria-label', 'Cart, ' + c.textContent + ' items'); }
          if (document.getElementById('added') && !add.closest('.overlay')) RP.open('added');
          else RP.toast(ic.check + '<span>' + esc(add.dataset.add) + ' added</span><a href="m-cart.html">View cart</a>');
          setTimeout(() => { add.textContent = label; add.classList.remove('done'); }, 2600);
        }
        const op = e.target.closest('[data-open]');
        if (op && document.getElementById(op.dataset.open)) { e.preventDefault(); RP.open(op.dataset.open); }
        const cl = e.target.closest('[data-close], .scrim');
        if (cl) { const o = cl.closest('.overlay'); if (o) RP.close(o.id); }
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') document.querySelectorAll('.overlay.is-open').forEach((o) => RP.close(o.id));
      });
      document.querySelectorAll('.overlay:not(.is-open)').forEach((o) => o.setAttribute('inert', ''));
      if (location.hash) { const o = document.getElementById(location.hash.slice(1)); if (o && o.classList.contains('overlay')) RP.open(o.id); }
    }
  };
  window.RP = RP;
})();
