# UX best practice: screen and feature inventory (14 Dec 2026)

Desk research behind the Readers Planet screen list. The MUST / SHOULD / COULD marks are judgements for a v1
Pakistani bookstore. Source IDs map to the list at the end.

Caveats:
- Many detailed Baymard guidelines are paywalled, so the free articles were used.
- The NN/g mega-menu article is from 2017.
- The POD, legal and admin sections came from sub-research and were not re-checked.
- Not legal advice. The legal page wording must come from the client or their lawyer.

## Inventory

### Navigation and discovery
- **MUST: desktop mega menu.** Show the first and second category levels together, and make the parent headers clickable [B1][B2][N1].
- **MUST: mobile drill-down.** Put "View all [category]" as the first row at every level [B3].
- **MUST: "All categories" page,** as an A–Z list or a tree [N1].
- **MUST: category landing pages** with subcategory thumbnail tiles above any promos, for the first 1–3 levels [B2][B4].
- **MUST: breadcrumb.** One canonical breadcrumb, plus "Back to results" [N2][B5].
- **SHOULD:**
  - highlight the current section in the nav [B2]
  - static homepage shelves, not auto-rotating carousels [B2]
- **COULD:** recently viewed [B6].

### Search
- **MUST: autosuggest** with query suggestions and scoped suggestions ("in Urdu novels") [B7][B8].
- **MUST: tolerant matching:** typos, phonetic matches, and Urdu ↔ Roman Urdu synonyms [B9].
- **MUST: search results** with category-specific filters, and a direct jump when the query exactly matches a category [B10][B8].
- **MUST: no-results page.** Show results for a simplified query (3–5 products), related categories, bestsellers and WhatsApp help [B6].
- **MUST: query types:** ISBN search, and product-type queries such as "O level physics" [B11].
- **SHOULD: author, series and ISBN matches** inside the suggestions, kept visually secondary [B7].

### Category and listing
- **MUST: facets.** Language, format, price, publisher, author, availability, age/level, rating, new.
  - Multi-select: OR within a facet, AND across facets.
  - Show 5–10 facets and collapse the rest [B12].
- **MUST: counts on every filter value;** hide or disable values with zero results [B12][O1].
- **MUST: applied-filter chips** with Clear all [B13].
- **MUST: mobile filters** in a full-screen layer or bottom sheet, with a "Show N results" button [B12].
- **MUST: sorts:** relevance, bestselling, price, newest, rating [B14].
- **MUST: filter state in the URL** [B12].
- **MUST: language and format are filters,** not categories [B15].
- **MUST: book cards show** cover, title, author, format/language badges, price, stock or ETA, and rating [B16].
- **COULD (skip for v1): quick view.** Baymard finds it generally does more harm than good on desktop [B16].

### Product (work and editions)
- **MUST: one combined work + edition page** that opens on the best default edition [P1].
- **MUST: edition switcher** as buttons near the price (format, language, publisher) [P2][B17].
- **MUST: "Other editions and translations" table:** language, translator, publisher, year, format, price, stock [P1][P2].
- **MUST: delivery cost and date estimate,** plus COD availability, near Add to cart [B17][B18].
- **MUST: link to the returns policy** from the product page [B17][L1].
- **MUST: wishlist without logging in** [B17].
- **MUST: availability states:** pre-order, notify me, and import on demand with an ETA [P4][P5].
- **SHOULD: tabs:** an Overview tab (about the work and author) and a "This edition" tab (ISBN, pages, publisher, translator) [P1].
- **SHOULD: look inside** with our own page images, or a Google Books preview by ISBN [P3].
- **SHOULD: reviews** with a rating distribution whose bars filter the reviews [B19].
- **SHOULD: series box,** e.g. "Book 2 of 5" [P6].
- **COULD: gift option** [B17].

### Author, series, publisher
- **MUST: author page.**
  - Photo, bio, and the author's name in Urdu and English.
  - Works grouped by series, standalone and translations, with an edition filter.
  - A Follow / notify-on-new-book option [P7].
- **SHOULD:**
  - series page in reading order [P6][P8]
  - publisher page [P9]
  - translators shown as contributors with their own page [P10][P9]
- **COULD: box sets** linked to the works they contain.

### Cart
- **MUST: cart page.**
  - Each line: cover, format/language, quantity stepper, remove.
  - Totals: subtotal, delivery estimate and total, with a COD note [B20][B18].
- **SHOULD:**
  - a mini-cart drawer after adding a book [B21]
  - free-delivery progress [B18]
  - save for later [B17]
- **COULD: cross-sells** that relate to the cart contents [B18][B22].

### Account and auth
- **MUST: guest checkout** as the most prominent option [B18][B23].
- **MUST: phone-first sign-in** with an OTP by SMS or WhatsApp authentication template [N3][W3][O2].
- **MUST: offer account creation on the confirmation page** [B25][B23].
- **MUST: account dashboard:** orders (track, reorder, cancel), addresses, wishlist, returns, notify-me alerts, POD jobs, profile [B26][B27].
- **SHOULD: email + password fallback** with simple rules [B24].
- **COULD: Google sign-in.**

### Checkout and payment
- **MUST: enclosed single-page checkout** with phone, name, a searchable city field, address and landmark, plus a delivery date estimate [B18][B20].
- **MUST: explain the phone field** [B28].
- **MUST: payment methods:** COD (default), JazzCash, Easypaisa, and bank transfer with proof upload [O3][O4][A1].
- **MUST: receipt details on the confirmation page,** as the Consumer Protection Acts s.19 require [L2].
- **SHOULD: collapsed coupon field** [A2].

### Post-purchase
- **MUST: COD confirmation** by WhatsApp, SMS or call, with auto-cancel after 2 failed attempts. COD returns run 15–20%, against 2–5% for prepaid [O4][A3][A4].
- **MUST: order tracking page,** also open to guests with order number + phone.
  - Shows a status timeline, courier and tracking number, delivery date, items and address [B27].
- **MUST: WhatsApp/SMS updates:** confirmed, dispatched, out for delivery, delivered [W2].
- **SHOULD:** return/refund request flow [L1][L3]; review request after delivery [B25].

### Support and WhatsApp
- **MUST: contextual "Ask on WhatsApp"** on the product page, cart, help, no-results and order pages.
  - Uses a wa.me link with the title, ISBN/edition and URL pre-filled [W1].
- **MUST: help centre / FAQ,** plus phone and email [L4].
- **SHOULD: WhatsApp Business API** for confirmations, order updates and OTP [W4][W2].
- **COULD: global floating WhatsApp bubble.**
  - On mobile, hide it or inset it so it never covers controls.
  - Never show it on checkout or filter screens [B29][B7].

### Content and trust
- **SHOULD: reviews.**
  - A rating distribution that filters the reviews, a verified-buyer badge, and staff replies [B19][B30].
  - Sort by rating weighted by review count [B31].
- **SHOULD: curated reading lists** (staff picks, prize lists, school lists). No Pakistani competitor offers school-list upload, so this is a gap [P11][O5].
- **COULD:**
  - store-level reviews
  - Instagram/UGC embeds, which cost performance [B25]

### Legal and info pages (structure only; the client provides the wording)
- **MUST: refund/returns policy,** disclosed before the transaction and linked from the product and checkout pages.
  - Required by the Punjab and Sindh Consumer Protection Acts s.20 [L1][L5][L6].
- **MUST: terms and conditions:** legal name, address, PKR prices, payment/COD rules, cancellation [L7][L8].
- **MUST: privacy policy:** data shared with couriers, payment providers and WhatsApp [L7][W4][L9].
- **MUST: shipping/delivery:** areas, times, charges, COD rules, failed delivery [L7][L10].
- **MUST: contact:** phone, email, address, complaint process [L7][L8].
- **SHOULD:** FAQ, About.
- **COULD:** cookie banner (no Pakistani cookie law found) [L11].
- **Tax notes:**
  - Books are sales-tax exempt (Sixth Schedule, serial 32) [L12].
  - Couriers withhold tax on COD collections from 2025 [L13].

### Print on demand
- **MUST: calculator inputs:** trim (A5, 6×9, B5, A4), binding (paperback, hardcover, spiral), page count (rounded, with min/max), B&W or colour, paper 70/80 gsm white or cream, gloss or matte cover, quantity.
  - Grey out invalid combinations [D1–D4].
- **MUST: live PKR price,** per copy and total [D1][D4].
- **MUST: file upload:** separate interior and cover PDF uploads, and a cover template with spine width (Lulu formula: pages/444 + 0.06 in) [D4][D5].
- **MUST: automatic preflight:** 3 mm bleed, page count matches the quote, fonts embedded, ≥300 ppi.
  - Errors block the order; warnings need acknowledgement [D5–D7].
- **MUST: digital proof approval** [D3][D8].
- **MUST: POD job status timeline** with WhatsApp updates, and re-upload without losing the order [D9].
- **SHOULD:**
  - quantity-break tiers [D2][D3]
  - flipbook preview [D8]
  - paid physical proof for 10+ copies
  - prepayment or deposit
- **COULD:** paper sample kit.

### Admin back office
- **MUST: orders**
  - Order list with saved views as work queues: unconfirmed COD, awaiting payment proof, booked not picked up, RTO in transit [A6][A7].
  - Order detail with timeline, notes, and three separate statuses (order, payment, fulfilment) [A8][A9].
  - COD confirmation queue and payment verification queue [A3][A4][A10].
  - Courier booking (single and bulk) and airway bill printing [A11][A12].
- **MUST: catalog**
  - Works/editions/inventory with a bulk grid and CSV import by ISBN [A13][A14].
  - Category tree editor: add, drag, move, merge [A15][A16].
  - Authors/publishers/series/translators, with dedupe.
- **MUST: operations**
  - POD job queue.
  - Customers with COD refusal history; staff roles; audit log [A17–A19].
  - Delivery rates by city [A20].
- **SHOULD:** draft/manual orders for WhatsApp and phone orders [A21]; reviews moderation; discounts; homepage shelves; reports (confirmation rate, RTO % by city and courier).
- **COULD:** ONIX import.

### System states
- **MUST: empty states** for cart, wishlist, orders, search and filters, each with a next action [N4][B6].
- **MUST: zero results after filtering:** suggest which filter to remove [B12].
- **MUST: 404 page** with search, top categories and WhatsApp; old URLs 301-redirected.
- **MUST: out-of-stock edition:** point to other editions of the same work, plus notify me [P1][P4].
- **MUST: OTP states:** pending, expired, resend timer [W3].
- **SHOULD:** error, offline and slow-network states; cart preserved across sessions.

## Design rules with numbers

**Mega menu**
- Hover delay 300–500 ms; use a diagonal mouse path; no scrolling inside the panel.
- Users feel overwhelmed beyond about 10 subcategories per group [B2][N1].

**Taxonomy**
- Split a category once it reaches about 10 subcategories; keep at least 10 products per leaf.
- Shared attributes become filters [B2][B15].

**Autocomplete**
- No more than 10 suggestions on desktop and 4–8 on mobile; no scrollbar.
- Highlight the predicted part of each suggestion; full keyboard navigation.
- Hide sticky chat while the keyboard is open [B7].

**Filters**
- 5–10 visible facets; tap targets at least 44 px.
- Desktop updates live; mobile uses "Show N results" with a live count.
- Never "Filter (3)" without showing the applied values [B12][B13].

**Carousels**
- Desktop: 5–7 s per slide, pause on hover. Mobile: no autorotation [B2].

**Forms**
- Mark both required and optional fields; explain the phone field [B20][B28].

**WhatsApp**
- Link format: `https://wa.me/92XXXXXXXXXX?text=<url-encoded>` [W1].

**Urdu**
- Wrap Urdu with `dir="auto"` or `<bdi>` and `lang="ur"`.
- Nastaliq needs a line-height of about 2 [I1–I5].

**POD files**
- 3 mm bleed (0.625 in for case-wrap), 0.5 in safety margin, 300 ppi.
- No spine text under 48 pages [D5][D6].

## Data model sketch (FRBR / ONIX / Open Library)

```
Work(id, canonical_title, original_language, original_work_id → Work (translations), relation_type,
     description, primary_category_id, slug)
Edition(id, work_id, isbn13, title_as_printed, language, format, publisher_id, edition_statement, pub_date,
        pages, dimensions, cover_image, sample_pages[], price, stock_qty,
        availability(in_stock|preorder|import_on_demand|out_of_print), eta_days, is_default_for_work)
Contributor(id, name_en, name_ur, slug, bio, photo, aliases[])
WorkContributor(work_id, contributor_id, role, sort)      EditionContributor(edition_id, contributor_id, role: translator…)
Publisher(id, name_en, name_ur, slug, logo)               Series(id, name_en, name_ur, slug) + SeriesWork(position, is_primary)
Category(id, parent_id, name_en, name_ur, slug, path, depth, sort)  + closure table for descendant queries
WorkCategory(work_id, category_id, is_primary)            -- cross-listing; primary drives breadcrumb + canonical URL
Bundle/BundleItem, Collection/CollectionItem (shelves, reading lists, school lists), NotifyRequest
```

How the model handles one book in several languages and editions:
- A translation is its own Work, linked to the original by `original_work_id`. The product page shows
  "Also available in Urdu", and the editions table combines the linked works.
- Each publisher's and each format's printing is a separate Edition under its Work.
- Mark up the product page as schema.org `Book` with a `workExample` per edition.
- Orders keep three independent statuses (order, payment, fulfilment).
  A COD order can't be booked with the courier until it is confirmed; a prepaid order can't be booked until it is paid.

## Sources

B = Baymard, N = NN/g, P = publishing, W = WhatsApp/Meta, O = market, I = i18n, L = legal, D = POD, A = admin platforms.
- B1 https://baymard.com/blog/main-navigation-product-categories · B2 https://baymard.com/blog/ecommerce-navigation-best-practice · B3 https://baymard.com/blog/mobile-main-nav-view-all · B4 https://baymard.com/blog/ecommerce-sub-category-pages · B5 https://baymard.com/blog/ecommerce-breadcrumbs · B6 https://baymard.com/blog/no-results-page · B7 https://baymard.com/blog/autocomplete-design · B8 https://baymard.com/blog/search-scope · B9 https://baymard.com/blog/offer-autocomplete-suggestions-for-misspellings · B10 https://baymard.com/guidelines/376-category-specific-filters-for-sitewide-searches · B11 https://baymard.com/blog/ecommerce-search-query-types · B12 https://baymard.com/learn/ecommerce-filter-ui · B13 https://baymard.com/blog/how-to-design-applied-filters · B14 https://baymard.com/blog/current-state-product-list-and-filtering · B15 https://baymard.com/blog/ecommerce-over-categorization · B16 https://baymard.com/blog/ecommerce-quick-views · B17 https://baymard.com/blog/current-state-ecommerce-product-page-ux · B18 https://baymard.com/learn/reduce-cart-abandonment · B19 https://baymard.com/blog/user-ratings-distribution-summary · B20 https://baymard.com/blog/current-state-of-checkout-ux · B21 https://www.baymard.com/ecommerce-design-examples/added-to-cart-confirmation · B22 https://baymard.com/checkout-usability/benchmark/step-type/cart · B23 https://baymard.com/blog/make-guest-checkout-prominent · B24 https://www.baymard.com/blog/password-requirements-and-password-reset · B25 https://baymard.com/blog/post-checkout-ux-best-practices · B26 https://baymard.com/blog/accounts-and-self-service-ux-research-2026 · B27 https://baymard.com/blog/integrate-tracking-info · B28 https://baymard.com/blog/explain-phone-number-field · B29 https://baymard.com/blog/live-chat-usability-issues · B30 https://baymard.com/blog/respond-to-negative-user-reviews · B31 https://baymard.com/blog/sort-by-customer-ratings · B32 https://baymard.com/blog/mobile-dropdown-navigation
- N1 https://www.nngroup.com/articles/mega-menus-work-well/ · N2 https://www.nngroup.com/articles/breadcrumbs/ · N3 https://www.nngroup.com/articles/passwordless-accounts/ · N4 https://www.nngroup.com/articles/empty-state-interface-design/
- P1 https://blog.openlibrary.org/2020/07/08/re-thinking-open-librarys-book-pages/ · P2 https://kdp.amazon.com/en_US/help/topic/GTQGN866DSS6XBD2 · P3 https://developers.google.com/books/docs/viewer/developers_guide · P4 https://www.waterstones.com/help/ordering-with-us/2561 · P5 https://uk-support.bookshop.org/en/support/solutions/articles/65000177799 · P6 https://kdp.amazon.com/en_US/help/topic/G29L44KLZ6RDYGDP · P7 https://authornews.penguinrandomhouse.com/have-you-made-your-amazon-author-central-page/ · P8 https://www.goodreads.com/series/98250 · P9 https://www.booknetcanada.ca/blog/2022/11/11/work-relationships-and-onix-codelists-issue-59 · P10 https://www.oclc.org/content/dam/research/publications/library/2002/oneill_frbr22.pdf · P11 https://bookshop.org/lists/2026-summer-reading-list · P12 https://home.bic-media.com/onix_info/3-0-2/codelists/onix-codelist-51.htm · P13 https://www.github.com/internetarchive/openlibrary/wiki/Understanding-The-Data-Model · P14 https://www.goodreads.com/topic/show/899-combining-translations · P15 https://schema.org/workExample
- W1 https://faq.whatsapp.com/5913398998672934/ · W2 https://developers.facebook.com/docs/whatsapp/pricing · W3 https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/authentication-templates/authentication-templates/ · W4 https://whatsappbusiness.com/policy/
- O1 https://shopify.dev/docs/storefronts/themes/navigation-search/filtering/storefront-filtering/storefront-filtering-ux · O2 https://www.daraz.pk/wow/i/pk/payment-partners/daraz-wallet · O3 https://www.trade.gov/country-commercial-guides/pakistan-ecommerce · O4 https://thenews.com.pk/print/940325-lack-of-trust-payment-options-major-bugs-in-digital-growth · O5 https://propakistani.pk/2016/07/21/get-set-school-yayvo-launches-dedicated-store-for-school-accessories/
- I1 https://www.w3.org/International/articles/inline-bidi-markup/ · I2 https://www.w3.org/TR/arab-ur-lreq/ · I3 https://fonts.google.com/noto/specimen/Noto+Nastaliq+Urdu/about
- L1 https://faolex.fao.org/docs/pdf/pak195698.pdf · L5 https://sja.gos.pk/assets/Updated_Laws/Sindh%20Consumer%20Protection%20Act,%202014.pdf · L6 https://dawn.com/news/1851007/online-store-fined-for-delivering-substandard-products · L7 https://safepay.helpscoutdocs.com/article/79-website-checklist · L8 https://propakistani.pk/wp-content/uploads/2019/10/E-commerce-policy-draft-1.pdf · L9 https://www.dlapiperdataprotection.com/index.html?t=law&c=PK · L10 https://libertybooks.com/pages/shipping-delivery · L11 https://www.legal500.com/guides/chapter/pakistan-data-protection-cookies-cybersecurity · L12 https://download1.fbr.gov.pk/Docs/20245161352214828SalesTaxAct1990withIndexupdatedupto07.05.2024.pdf · L13 https://kpmg.com/us/en/taxnewsflash/news/2025/11/tnf-pakistan-withholding-tax-and-filing-requirements-for-digitally-ordered-goods.html
- D1 https://help.luludirect.lulu.com/en/support/solutions/articles/64000310950 · D2 https://www.blurb.com/pricing · D3 https://pothi.com/pothi/faq/printing-books · D4 https://www.bookshub.pk/?p=24106 · D5 https://help.api.lulu.com/en/support/solutions/articles/64000254616 · D6 https://www.ingramspark.com/blog/file-requirements-for-print-books · D7 https://help.lulu.com/en/support/solutions/articles/64000274330 · D8 https://blog.lulu.com/what-is-a-proof-copy/ · D9 https://www.printivity.com/help-center
- A1 https://help.shopify.com/en/manual/payments/manual-payments · A2 https://help.shopify.com/en/manual/discounts · A3 https://apps.shopify.com/confirmify · A4 https://www.markaz.app/blog-post/cod-return-rates-in-pakistan-how-to-reduce-them · A5 https://woocommerce.com/document/managing-products/product-reviews/ · A6 https://help.shopify.com/en/manual/shopify-admin/productivity-tools/searching-filtering-views · A7 https://help.shopify.com/en/manual/shopify-admin/productivity-tools/bulk-actions · A8 https://help.shopify.com/en/manual/orders/order-status · A9 https://docs.saleor.io/developer/order/order-status · A10 https://woocommerce.com/document/managing-orders/order-statuses/ · A11 https://apps.shopify.com/universal-courier-pakistan · A12 https://help.shopify.com/en/manual/fulfillment/managing-orders/printing-orders/packing-slips · A13 https://help.shopify.com/en/manual/shopify-admin/productivity-tools/bulk-editing · A14 https://woocommerce.com/document/product-csv-importer-exporter/ · A15 https://experienceleague.adobe.com/en/docs/commerce-admin/catalog/categories/categories · A16 https://docs.saleor.io/developer/products/overview · A17 https://apps.shopify.com/veriorders · A18 https://help.shopify.com/en/manual/your-account/users/roles/permissions/store-permissions · A19 https://woocommerce.com/document/order-edit-logger/ · A20 https://woocommerce.com/document/setting-up-shipping-zones/ · A21 https://help.shopify.com/en/manual/orders/create-orders
