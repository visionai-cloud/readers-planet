# Competitor research: raw findings (14 Dec 2026)

Working notes behind the competitor proposal. Measured from Lahore (Falcon Broadband) on 14 Dec 2026.
Lighthouse 13.6.0, one run per page, default mobile emulation (slow 4G, 4× CPU slowdown). Scores can vary by ±10 between runs.

## Sites in scope

| Key | Site | Type |
|---|---|---|
| readings | readings.com.pk | Big general bookstore + publisher + physical outlets. **Main UX reference (user's pick).** |
| liberty | libertybooks.com | Big general bookstore + publisher + stores |
| obo | onlinebooksoutlet.com | Online-only, very large catalog, Urdu + English |
| paramount | paramountbooks.com.pk | Publisher/distributor, medical/academic + children |
| saeed | saeedbookbank.com | Historic Islamabad bookstore |
| bukhari | bukharibooks.com | Lahore, academic/Urdu, new + used |
| linkshop | linkshop.pk | Karachi, Urdu literature, religious, international shipping |
| sangemeel | sangemeel.shop | Urdu literary publisher (Lahore) |
| kitabain | kitabain.com | Buy/sell marketplace, new + used |
| bookberry | bookberry.pk | Printing services + bookstore |
| daraz | daraz.pk/books | Marketplace benchmark |

Excluded: kitabghar.pk (Urdu novel reading guides, not a store) and kitabdost.com (PDF downloads).

## Platform, hosting, catalog

| Site | Platform | Hosting/CDN | Catalog (from sitemap) |
|---|---|---|---|
| readings | Next.js front end, client-rendered; still loads jQuery 1.10, Bootstrap 4, XPay (XStak) | CloudFront; resets HTTP/2 connections from Chromium (works with HTTP/2 off) | n/a (no sitemap in robots.txt) |
| liberty | Shopify | Cloudflare | ~61 product sitemaps × ~1,000 ≈ 61k |
| obo | Shopify | Cloudflare | ~252 product sitemaps ≈ 250k (claims "250,000+ books") |
| paramount | Shopify + Klaviyo | Cloudflare | ~9k |
| saeed | Classic ASP on **IIS 7.5** | none | n/a |
| bukhari | WordPress + WooCommerce + Elementor | Hostinger (hcdn) + LiteSpeed | ~2.7k (claims "2,700+") |
| linkshop | OpenCart | Apache, no CDN | n/a |
| sangemeel | Shopify | Cloudflare | ~3k |
| kitabain | Laravel | Apache 2.4.29 (Ubuntu), no CDN | n/a |
| bookberry | Nuxt | Cloudflare | n/a |

## Homepage HTML / SEO audit (server HTML, before JavaScript runs)

| Site | Title | Meta desc | H1 | Canonical | JSON-LD | robots.txt sitemap | Notes |
|---|---|---|---|---|---|---|---|
| readings | "Readings - Largest Online Bookstore in Pakistan" | 156 | **0** | **none** | **none** | **none** | Server HTML has **no `<a>` links**; everything is rendered in the browser |
| liberty | "Liberty Books - Pakistan's Largest Online Bookstore" | 152 | 1 | yes | Organization, WebSite | yes | 927 KB HTML, 72 scripts, 67 stylesheets |
| obo | "Online Book Store Pakistan \| Books & Urdu Novels - OnlineBooksOutlet" | 152 | 1 | yes | **BookStore**, Organization, WebSite | no sitemap line | Strongest SEO; meta desc has COD, free delivery, rating |
| paramount | "Paramount Books – Pakistan's Online Book Store" | 166 (truncated) | 1 | yes | Organization, WebSite | yes | Lighthouse desktop flags robots.txt as invalid |
| saeed | "Welcome to SAEED BOOK BANK :: One of the largest online book store ::" | 126 | 0 | none | none | **no robots.txt (404)** | **No viewport meta (not mobile-friendly); expired TLS certificate**; URLs like `prod.asp?bstslrid=159357` |
| bukhari | "Bukhari Books \| Buy Books Online in Pakistan — 2,700+ Titles" | 217 (too long) | 0 | yes | Yoast set | yes | 1.1 MB HTML; **271 of 283 images have no alt**; theme demo categories (fashion, electronics, T-shirt PNGs) still live |
| linkshop | "Largest Online Book Store in Pakistan \| Link Shop" | 47 (thin) | 1 | none | Organization, WebSite | none | 907 KB HTML; category page didn't finish in 75 s; frequent connection resets |
| sangemeel | "Sang-e-meel Publications" | 124 | 1 | yes | Organization, WebSite | yes | |
| kitabain | "Online Book Marketplace, Bookstore to Buy Sell Books in Pakistan" | **0** | 6 | none | none | none | apex domain cert doesn't match (only www works) |
| daraz | (empty in server HTML) | 0 | 1 | none | none | — | Fully client-rendered |

Note: Readings, Liberty, OBO and Paramount all claim to be "largest" in their title or hero.

## Lighthouse (mobile unless noted)

| Page | Perf | A11y | BP | SEO | FCP s | LCP s | TBT ms | CLS | TTFB ms | MB | Requests |
|---|---|---|---|---|---|---|---|---|---|---|---|
| readings home | 31 | 82 | 54 | 100 | 2.89 | **24.27** | 3930 | 0.036 | 995 | 6.51 | 129 |
| readings home (desktop) | 12 | 78 | 46 | 100 | 1.75 | 12.2 | 827 | 0.441 | 324 | 6.72 | 173 |
| liberty home | 60 | 94 | 73 | 100 | 1.46 | 1.46 | 3728 | 0 | 39 | **13.67** | **511** |
| liberty home (desktop) | 65 | 92 | 73 | 100 | 0.53 | 0.53 | 646 | 0.019 | 41 | 16.51 | 512 |
| liberty product | 60 | 83 | 73 | 100 | 1.65 | 1.65 | 2930 | 0.001 | 38 | 4.21 | 533 |
| liberty category | 59 | 97 | 77 | 92 | 1.67 | 1.67 | 13498 | 0.016 | 36 | 4.19 | 540 |
| obo home | 44 | 93 | 73 | 100 | 1.24 | 6.16 | 3993 | 0 | 36 | 3.04 | 307 |
| obo home (desktop) | 54 | 93 | 77 | 100 | 0.38 | 0.69 | 540 | 0.572 | 49 | 2.74 | 301 |
| obo product | 52 | 94 | 77 | 100 | 1.25 | 4.47 | 4585 | 0 | 43 | 3.0 | 425 |
| obo category | 53 | 93 | 77 | 100 | 1.34 | 4.8 | 2631 | 0.035 | 38 | 2.56 | 307 |
| paramount home | 51 | 100 | 77 | 100 | 1.72 | 3.33 | 4905 | 0.013 | 33 | 4.82 | 447 |
| paramount home (desktop) | 80 | 97 | 73 | 92 | 0.53 | 1.32 | 206 | 0.024 | 46 | 3.14 | 197 |
| paramount product | 56 | 93 | 77 | 100 | 1.63 | 3.95 | 4725 | 0 | 45 | 3.6 | 440 |
| paramount category | 35 | 97 | 73 | 100 | 1.7 | 11.75 | 4711 | 0 | 50 | 4.55 | 427 |
| bukhari home | 27 | 82 | 96 | 92 | 4.65 | 11.83 | 9780 | 0.009 | 210 | 2.26 | 241 |
| bukhari home (desktop) | 36 | 82 | 96 | 92 | 1.81 | 3.77 | 1237 | 0.008 | 444 | 2.4 | 242 |
| bukhari product | 53 | 85 | 96 | 92 | 3.3 | 3.54 | 2162 | 0 | 431 | 1.57 | 195 |
| bukhari category | 52 | 82 | 96 | 85 | 2.7 | 3.9 | 1575 | 0.037 | 434 | 1.1 | 103 |
| sangemeel home | 49 | 90 | 77 | 100 | 1.64 | 3.65 | 7499 | 0 | 38 | 9.26 | 509 |
| sangemeel product | 37 | 90 | 77 | 100 | 2.04 | 6.0 | 11774 | 0 | 212 | 13.39 | 706 |
| kitabain home | 37 | 78 | 92 | 75 | 3.22 | 5.03 | 557 | 0.322 | **2259** | **11.22** | 52 |
| kitabain category | 50 | 80 | 92 | 83 | 3.37 | 4.87 | 639 | 0.071 | 1622 | 8.88 | 43 |
| bookberry home | 36 | 98 | 100 | 100 | 1.44 | 14.74 | 2902 | 0 | 631 | 2.1 | 163 |
| daraz /books | 20 | 44 | 54 | 77 | 1.5 | 19.5 | 12739 | 0.28 | 162 | 1.35 | 67 |
| saeed (all pages) | — | — | — | — | Lighthouse refused: `INSECURE_DOCUMENT_REQUEST` (expired certificate) | | | | | | |
| linkshop | not measured (pages time out / connections reset) | | | | | | | | | | |

Takeaways:
- **No competitor scores above 60 on mobile performance.**
- The Shopify stores respond in about 40 ms, but are weighed down by heavy pages (500+ requests, 4–14 MB) and third-party apps.
- The custom-built stores (Readings, Kitabain, Bukhari) are slow at the server (200 ms – 2.3 s to first byte).

## Policies (as published on 14 Dec 2026)

| Site | Returns | Delivery / fees | Payments seen |
|---|---|---|---|
| liberty | **No return/exchange.** Defects/wrong item only, within **24 h**. Refunds take 15–30 days, cost a **Rs 250 fee**; under Rs 1,500 refunded as coupon only | Shipping policy page is nearly empty | COD, debit cards, bank transfer |
| obo | **7-day returns**; contact via WhatsApp; COD refunds by bank/Easypaisa | Free over **Rs 3,000** (banner); shipping policy page empty | COD, JazzCash, Easypaisa |
| paramount | No general return. Defects only, 24 h, **voucher only (90 days)**, no cash refunds | "Shipping policy" URL **contains the privacy policy** | n/a |
| sangemeel | **"Books cannot be returned or exchanged."** | Customer must **confirm the order by text/WhatsApp/email**; dispatch next business day; 3–5 business days; no courier to villages; free shipping over a threshold | n/a |
| bukhari | n/a | **"Cash on Delivery not available"** on the homepage; next-day delivery within Lahore; product pages say "Delivery all over Pakistan, charges will apply", "Title may be different", prices change with the exchange rate | Easypaisa, WhatsApp orders |
| readings | Footer has Returns, Cancelling, Tracking, International Orders pages | "Bank Card Discounts" in header | XPay (XStak) |
| linkshop | n/a | International shipping rates page | WhatsApp ordering |

## UX observations

**Readings (main reference)**
- Header: Login, Register, Bank Card Discounts. Search box labelled "Keyword | Title | Author | ISBN | Publisher", with Advanced Search and Request a Book. Orders + Cart.
- Category bar: All Books · Fiction · Non-Fiction · Young Adults · Children · Urdu Books · Our Publications · High Discounts | Stationery & Art Supplies · Toys & Games | Send Gift Card.
- Homepage: one promo banner, then 6 shelves, each with View All: New Releases, New at Readings, New in Our Publications, Coming Soon (Pre-Order), International Bestsellers, Bestsellers in Our Publications.
- Mobile: search first, then three accordions: All Books / Non-Book Items / High Discounts. Any category is two taps away.
- Book card:
  - title, author
  - stock state: In Stock / Pre-Order with "In Stock Around <date>" / Out of Stock with "Availability in 6–8 weeks on receipt of order" / pre-order notify bell
  - prices: list price, our price, discount %, saved
  - share, wishlist and cart icons
- Product page: format + year, author, stock badge, list/our price, discount %, saved, category, sub-category, publisher, ISBN, pages, weight, dimensions, contributors. Sticky Buy Now / Add to Cart / wishlist / share on mobile.
- Footer: About (Who We Are, Outlets, Careers); Contact (phone + WhatsApp with hours, email, manuscript submissions); Help (Placing an Order, Payment, Packing and Shipping, Tracking, Cancelling, Returns, International Orders, Mobile App).
- Weak spots:
  - Imported books show the **list price in GBP/USD** next to the PKR price.
  - The cart action is an unlabeled icon; each card has 5 price lines.
  - Product data gaps ("Pages: 0", "Shipping Weight: 0").
  - Large blank area around the product image.
  - Slow on mobile; not server-rendered.

**OBO**
- Strongest trust messaging: 4.8★ from 1,417 Google reviews, 1,570 Facebook reviews, 50,000+ orders, COD nationwide, free delivery over Rs 3,000, WhatsApp button.
- Hero search box ("Search book, author or ISBN").
- Search results show 144 results, filter & sort, ratings, and the Urdu translation next to the English edition.
- Product page: author link, review summary, price vs compare-at price, "You save Rs 365 (25%)", Add to cart + Buy it now.

**Liberty**
- An email-signup popup covers the page on first view of every page (home, search, product).
- The product page's first mobile screen is all cover image; the title is a scrolling marquee; price and Add to Cart are below the fold.
- Bottom nav on mobile: Home / Our Picks / Request a Book / Account.
- Banner: "Old accounts are history — sign up fresh" (they re-platformed and dropped customer accounts).

**Paramount**: title in all caps; cover fills the first screen; five floating social buttons sit over the content.

**Bukhari**
- Logo reads "Bukhribooks" (misspelt).
- 0 reviews on products; sticky Add to Cart + Buy Now.
- Category icons on home, including theme-demo leftovers.

**Saeed**: about 2005 desktop-only table layout; "Couldn't load plugin" (Flash); price shown as "UK.P 9.99 = PAK Rs. 4000.2957"; copyright 2003–2005.

## Market context (secondary sources)

- About 6 in 10 Pakistani online shoppers prefer COD (Gallup & Gilani survey, Dawn, May 2026: https://www.dawn.com/news/1962597).
- Digital payments are 29% of retail payments by value (SBP data cited by Dawn: https://www.dawn.com/news/amp/1962597).
- Web traffic split is roughly half mobile, half desktop. StatCounter's pages disagree month to month: https://gs.statcounter.com/platform-market-share/desktop-mobile-tablet/pakistan
- About 149M internet users, 57.3% penetration (DataReportal Digital 2027 Pakistan: https://datareportal.com/reports/digital-2027-pakistan).

## Readings info and legal pages (captured 14 Dec 2026)

Readings' footer items are click handlers, not `<a>` links (the homepage has zero anchors), so crawlers can't follow them.
URLs were found by clicking each item and probing likely slugs:

| Group | Page | URL | Sections |
|---|---|---|---|
| About | Who We Are | `/who-we-are` (also `/about-us`) | prose |
| | Outlets | `/outlets` | store list |
| | Careers | `/careers` | short |
| | Contact | `/contact-us` | phone, WhatsApp, email |
| Help | Placing an Order | `/placing-order` | Website / Email / Telephone / SMS orders |
| | Payment | `/payments` | — |
| | Packing and Shipping | `/packing-shipping` | Packing, Shipping, Charges, Methods, Delivery time (Nationwide, Lahore) |
| | Tracking Orders | `/tracking-order` | short |
| | Cancelling Orders | `/cancelling-order` | — |
| | Returns | `/returns` | Replacements / Refunds |
| | International Orders | `/international-orders` | — |
| | Mobile App | `/readings-mobile-app` | — |
| Legal | Privacy Policy | `/privacy-policy` | — |
| | Terms & Conditions | `/terms-conditions` | — |
| Offers | Bank Card Discounts | `/card-discounts` | table: BIN number, card category, card type, discount %, cap |

No FAQ, request-a-book or manuscript-submission page was found (all 404).
Scripts: `research/scripts/readings_footer_click.py`, `research/scripts/readings_guess_urls.py`.

## Feature study (captured 14 Dec 2026)

Headless Playwright pass over Readings, Liberty, OBO and Paramount, plus Bookberry's print page.
Nothing was submitted and no account was created; one item went into each cart to see the cart and the first checkout step.
Full notes and screenshots: `research/raw/features/` (git-ignored). Scripts: `research/scripts/rd_*.py`, `lb*.py`, `obo*.py`, `pm*.py`, `shop_*.py`, `bb_calc.py`, helpers `rdlib.py`, `fx.py`.

**Not checked:** product pages on Liberty, OBO and Paramount (Shopify) showed a "verify you are human" page to the headless browser,
so their reviews, Q&A, edition links and notify-me were not seen. Also not checked: Paramount's mobile filters, Liberty's tracking page,
Readings' mobile menu, and the privacy and terms pages of Readings and OBO.

**Category depth**

| Site | Top level | Depth | Size |
|---|---|---|---|
| Readings | 11 | Mega menu: curated lists, "Popular" column, 5-column "All Categories" grid | ~524 menu links, 278 category IDs, URLs up to 4 levels; Fiction sidebar lists 46 subcategories with counts |
| Liberty | 9 | 2 | ~105 subcategory links, 346 collections |
| OBO | 12 | 3 (12 / 107 / 61) | 169 collections |
| Paramount | 7 | 3 | 40 leaf categories in the menu; 3,000+ collections, mostly one per author |

**What each site does**
- Filters:
  - Readings: subcategory and language with counts, plus one status/sort select. Its search results have no filters.
  - Liberty: messy facets: raw tag strings, binding codes such as "No Finding (4)", and an ISBN facet.
  - OBO: author, language, category, availability and price, with counts. Facets disappear on very large collections (Fiction, 25,001 products).
  - Paramount: availability and price only.
- Search: Readings' autosuggest is text only. Liberty shows chips and product cards. OBO shows query suggestions with thumbnails, and the Urdu translation of Atomic Habits appears right under the original.
- Authors and editions: no site has a real author page or links between editions. Each format is a separate product. No series or reading-order pages anywhere.
- Accounts: Readings uses email and password; the Shopify sites use an emailed code. All four allow guest checkout.
- Carts:
  - Readings: cart page split by availability, with gift wrap, "do not include invoice", notes, promo and gift-card fields; Rs 150 shipping.
  - OBO: drawer with a free-delivery progress line, a volume-discount nudge and cross-sells; Rs 199 delivery, free over Rs 3,000.
  - Liberty: fake countdown timer and a "Pay in 3" option; Rs 250 shipping.
  - Paramount: Rs 249 shipping plus a Rs 1 FBR POS fee.
- WhatsApp: only OBO has a floating button, with messages prefilled for each page. OBO's "Track your order" opens WhatsApp; Readings asks for order number and email.
- Reviews: OBO shows stars on cards, Google (4.8, 1,417) and Facebook (1,570) badges, and a reviews page filtered by photos and verified buyers. Readings has none.
- Quick view: only Liberty.
- Print on demand:
  - OBO: instant total; Rs 3, 4, 5 and 6 per page (B&W novel size, B&W A4, colour novel size, colour A4). Paperback binding Rs 150, free at 300+ pages; hardcover +Rs 400. Orders hand off to WhatsApp with the spec prefilled; dispatch in 24 hours.
  - Bookberry (page linked only from the sitemap): paper, size, colour, binding, lamination, quantity under 50, 5 MB upload. Rs 7.04 per page for B&W A5 70 gsm, up to Rs 26.93 for colour art paper; binding Rs 60–350; 200 pages × 1 copy came to Rs 1,608.

**Copy:** OBO's page-specific WhatsApp messages; OBO's cart drawer; instant print calculators with a WhatsApp handoff;
Readings' mega menu and category lists with counts; OBO's faceted filters and mobile filter drawer; autosuggest that shows the translation next to the original;
Readings' checkout extras and cart split by availability; Readings' out-of-stock handling and advanced search; OBO's review badges and class-wise school collections.

**Avoid:** dirty facet values and duplicate author spellings; policy pages that are blank, swapped or contradict each other
(Paramount's shipping URL holds the privacy text and its refund pages say 24 hours and 3 days; OBO's shipping policy is blank);
fake countdown timers and entry popups; on Readings, one Add to Cart click added 2 copies, lead times differ between search and product page ("4-6" vs "6-8 weeks"),
list prices show in £ or $, and dimensions show as "0"; search results with no filters, a bare "No result found." page and a bare empty cart.

**The gap Readers Planet can own:** no competitor links an author to all their books, or a book to its other editions and translations.
