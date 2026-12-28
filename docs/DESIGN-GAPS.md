# Design vs store: checklist

The store is to match the design (`design/`): customer mobile (`design/customer/m-*.html`), customer desktop
(`design/customer/desktop/*.html`) and admin (`design/admin/*.html`). This list comes from comparing each page side by
side at 390 px (design left, store right), on 2026-12-17. Ticked items are built on `feat/design-match`.

**Status, 2026-12-18.** Built: the shell (strip, header, back bars, menu, footer, WhatsApp pill), home, book page, cart,
checkout, track, author header, All categories, Request a book, help pages, print on demand (calculator, upload, job
page, admin jobs and rates), the admin shell (sidebar, top bar) and dashboard, the orders list's columns, and the admin
screens for store details, help pages and book requests. Still open (below, unticked): the search screen's full-screen
suggestions, the category page's sticky bar and load-more, the
author facet, and the admin's books list, book editor and settings
layouts, which work but are less dense than the design.

Owner's decisions (2026-12-17):
- **Customer accounts:** deferred on 2026-12-17, then built on 2026-12-18 with email and password: Sign in and
  Wishlist in the header, hearts on books, and the account's Orders, Wishlist, Addresses and Profile. Guests can keep
  a wishlist too (in their browser, up to 50 books), taken into the account when they sign in.
- **Quick view** (QuickView.html): built, from a card's cover on desktop, with Look inside (N pages) when the edition has them. Still out: the
  design's phone code sign-in (needs an SMS or WhatsApp provider), Notifications in the account, and Return or replace
  on orders. Write a review, alerts and Print jobs in the account are built (2026-12-24, below).
- **Print on demand:** build now.
- **Ratings:** from Goodreads, typed by staff (rating and count) in the book editor, plus a "Read reviews on Goodreads"
  link from the ISBN. Goodreads has had no API since 2020, and copying ratings automatically breaks its terms.
- **Reviews (asked for 2026-12-23, built 2026-12-24):** the design's own reviews, beside the Goodreads rating: only
  customers whose order with the book was delivered can write one (one per book, all editions), from Write a review on
  the order in their account or on the book page. Staff check each before it shows (and again after any change), can
  reply under it, and see the low ratings without a reply (admin reviews.html). The book page shows the average, the
  stars' bars and the newest three; Read all goes to every review, sorted newest, highest or lowest first. A review
  shows the first name, the city it was delivered to, Verified buyer and the edition. Search engines get the stars
  only from these reviews, never Goodreads'. Not built: Most helpful (needs readers' votes).
- **Help pages:** written and published by staff in the admin. A page and its links appear only once published.
- **Alerts (asked for 2026-12-23, built 2026-12-24):** Notify me on an edition out of stock (the buy box, the
  editions table and the button under a book's card, which used to open WhatsApp), Tell me if the price drops (in the
  buy box), and Follow on the author page (Notify me of new books in the book page's author box). They're in the account's Wishlist and alerts (Wishlist.dc.html), each with Stop. A guest
  signs in first. With no message provider yet, staff send them: Admin → Alerts to send lists each customer whose
  moment has come, with the WhatsApp message (or email, without a number) written, and Mark as told. Not built:
  sending them automatically (needs WhatsApp's business API or email set up), and a target price of the customer's
  own (a price drop is below today's price).
- **Still out:** JazzCash and Easypaisa (waiting for merchant accounts), and automatic WhatsApp messages.

Anything in [brackets] in the design is a fact still to come from the client. The store shows it only once staff
enter it, and never makes it up.

## Shell (every page)

- [x] Top strip: "Track order" link on the right.
- [x] Header: logo beside Menu. Cart labelled "Cart", with a count badge and the label "Cart, N items". Sign in (the
  customer's name once signed in) and, on desktop, Wishlist with its count.
- [x] Compact back bar on the book, author, cart, checkout, track and print pages: back arrow, page title, search,
      cart.
- [x] Menu:
  - primary button
  - "All …" rows in lower case, as in the design
  - links below the categories: Authors A–Z, Print on demand (tagged New), Request a book, Track your order
- [x] Footer: the help footer.
  - **Links:** About us, Contact us, Delivery and charges, Payment methods, Track your order, Returns and refunds,
    Cancel an order, Request a book, Print on demand, FAQ, Privacy policy, Terms and conditions, Careers. Each shows
    only once it exists or is published.
  - **Bottom lines:** WhatsApp and hours; how you can pay (live methods only); © year, legal name, NTN (client facts).
- [x] WhatsApp button: a message for the page (book, cart, order, category, search, author).

## Home

- [x] Category chips: "Bestsellers" first and highlighted, then categories.
- [x] Hero:
  - copy: "We confirm every order by phone or WhatsApp before it ships."
  - a second button, "Request a book"
- [x] Book cards:
  - Add to cart on each card, labelled by stock state: Order now, Pre-order, Notify me
  - discount beside the price
  - the Goodreads rating when entered, as "★ 3.87 on Goodreads" (2026-12-28: a bare 3.87 read as the shop's own
    score); one star and the exact average, since a row of stars and the count left no room on a phone's card
- [x] Print on demand teaser: "Print your own book, from one copy" and "Work out a price".
- [x] Promises: Cash on delivery; Across Pakistan with the real free-delivery amount; Returns (once the returns page is
      published); WhatsApp help with its number and hours.
- [ ] "What readers say" on the home page: once there are published reviews to show (none are invented). Later.

## Search

- [x] Suggestions as a full screen on phones, with a Back arrow (the same field, so nothing typed is lost).
- [x] Each suggestion row shows the edition, Urdu title, price, stock and the matching letters in bold.
- [x] A help line under the suggestions.
- [x] "See all results" as a button.
- [ ] Popular searches: needs search-term data. Later.

## Category, filters, author

- [x] Category (phones):
  - the count under the title
  - a sticky Filter/Sort bar under the header
  - "Sort:" prefix on the sort control
  - applied-filter chips with Clear all
  - a "See all" chip after the subcategories, to the department on All categories
  - "Show more books" with "Showing N of M" instead of numbered pages (pages 1 to N together, `?upto=N`, up to 5, then numbered pages;
    desktop keeps numbered pages, as its design does)
- [x] Filters (phone sheet and desktop sidebar): facets fold open and shut; the design's order; On sale (Offers) with
  its count; price shortcuts (Under Rs 1,000, Rs 1,000–2,000, Over Rs 2,000), as in the design without counts.
- [x] Filters: an Author filter (`?authors=`, any of them, counted like the others; not on an author's own page).
- [x] Filters: rating (2026-12-28), "4 stars and up" and "3 stars and up" with counts, between Publisher and Offers as
  in the design, as one choice with Any rating (picking 4 replaces 3). Chosen: the Goodreads rating staff type in,
  labelled "Goodreads rating", not customer reviews (none yet). The book page fills its stars to the whole star below
  the average (3.87 shows three), so it always agrees with the filter; cards show one star and the exact average.
  Its chip removes it.
- [x] Author page (matched to Author.dc.html and m-author.html, 2026-12-23):
  - their photo (staff upload it), or their initials without one; Urdu name
  - the line under the name: a few words staff write ("Novelist and screenwriter"), their books, the languages those
    come in ("in Urdu and English": not "originals and translations", which the catalog doesn't record)
  - bio clamped to three lines, with Read more; Ask about their books on WhatsApp (desktop)
  - each series as a card, in reading order: number, cover, "Book 1 · Urdu, paperback · also in English", price; Buy
    the set puts one of each book that can be ordered in the cart and says what went in
  - "All books by …" with the language and In stock buttons and Sort, and the books across the page: no filter column
    (a filter from an older link is listed, to take off)
- [ ] Author page: "Follow: tell me about new books" (comes with alerts) and Readers also read (needs order data). Later.
- [x] Author page: Readers also like (2026-12-24): authors their customers bought too, from counted sales, shown once
  two different customers made the pairing. Empty until orders come.

## Book page

- [x] Breadcrumb as in the design. Edition tag "English · Paperback".
- [x] Quantity stepper beside Add to cart. Button label by stock state; Notify me for out of stock.
- [x] Delivery box: COD; free delivery over the real amount; the delivery fee and days for a city, with "change city".
- [x] Editions:
  - "Other editions N", with covers and a "This one" tag
  - translations listed as editions, with the translator
  - the hint line
- [x] About this book: clamped to four lines with Read more; the details box inside it.
- [x] Goodreads stars and a "Read reviews on Goodreads" link, in a section headed "Goodreads ratings" (2026-12-28),
  so it isn't taken for the shop's own beside Reviews.
- [x] More by the author (shelf).
- [x] Readers also bought (2026-12-24): from counted sales, a book once two different customers bought both; empty
  until orders come.
- [x] A sticky buy bar once Add to cart scrolls away.
- [x] Added to cart:
  - the button shows "✓ Added"
  - the cart count bumps
  - a bottom sheet with the line, progress to free delivery, and Checkout
  - Often bought together (2026-12-24): up to three books from the same orders that can be ordered now, each added
    with "+ Rs N" (the free-delivery line is priced again)
- [x] Look inside (built 2026-12-24): staff add sample pages per edition (images, up to 20, with captions, in an
  order they set) and a flip-through video (a YouTube link) in the edition editor. The book page shows Look inside
  and Video under the cover (a Look inside label over the cover on phones), and a Look inside section: the video tile
  and the pages, which open one at a time in a viewer (swipe, arrows, arrow keys). YouTube loads only when Play is
  pressed, from youtube-nocookie.com. The design's back-cover thumbnail and the video's length are not built (no back
  covers are stored; the length would need YouTube's API).

## Cart

- [x] Title with the count.
- [x] Lines grouped by "Ships in …" and "On order".
- [x] Remove in red, with Undo; Save for later, onto the wishlist (Undo puts it back in the cart).
- [x] Total row; sticky bar with the total and Checkout.
- [x] Payment line lists the live methods (cash on delivery, bank transfer).
- [x] Progress bar to free delivery.
- [x] Discount code box: "Have a discount code?" in the cart and at checkout; what it gives or why it doesn't apply,
  a Discount line, and the total less it (2026-12-23).
- [ ] "Send the in-stock books first": needs split shipments. Later.
- [ ] You might also like: needs recommendations. Later.

## Checkout

- [x] Back bar with "Secure".
- [x] A collapsible order summary at the top.
- [x] Numbered steps 1–3.
- [x] Sticky Place order bar.
- [x] Copy: "(optional)" in lighter type, the guest line, landmark and note placeholders, the delivery note (fee and
  days for the city). The design's "for the receipt" (email) and "No spam" are left out: we send no emails or messages
  for orders yet. Payment texts stay ours (they say what happens: a call, or a receipt to send).
- [x] Gift wrap (built 2026-12-24): staff set its fee in Store details (blank: not offered; 0: free). Checkout then
  offers "Gift wrap this order (Rs N)" above the note; its fee is in the total and on the order, its customer's
  page and the admin's (a Gift wrap flag in the lists and a note above the books for packing). No gift message: the
  note for us is there for that until the shop says it writes cards.
- [x] Terms line under Place order, linking the terms and the returns policy, each once published.

## Order placed and track

- [x] Order placed: a tick; "What happens next" steps; "Track this order" (the number filled in) and "Keep shopping".
  - "Confirm on WhatsApp" for cash on delivery (a message to the shop; we send nothing automatic yet, so the design's
    "We've sent a message" and the cancellation deadline, a client fact, are left out).
  - "Save your details for next time?" for guests: creating an account (or signing in) from here takes the order in,
    once the mobile number on the order is confirmed (or the account has the email given at checkout).
- [x] Track:
  - a "Find my order" button
  - result title "Order RP-…" with a status tag
  - "Placed [date]" in the summary line
  - an "Ask about this order on WhatsApp" button, and the returns policy link once published
  - The courier and tracking number show in the "With the courier" step. The tracking box's courier-site link waits
    for the courier URLs (client facts).
- [ ] Packages split into shipments, and Out for delivery: need split shipments. Later.

## Print on demand (new)

- [x] Service page, price calculator, PDF upload, print status (customer).
- [x] Print jobs and print rates (admin).

## Help pages and Request a book (new)

- [x] Help pages editable in the admin, shown once published.
- [x] Request a book: a customer form, and the requests in the admin.

## Desktop and admin

- [x] Compare the desktop screens with the store at 1440 px (2026-12-21). Close already: home, category, book, request a
  book, account orders and addresses, wishlist (Share and Add all in stock show once it has books). Done in this pass:
  - 404 inside the store and for unknown addresses: header and footer, a search box, shelves and departments, WhatsApp
    and Request a book.
  - No results: the closest matches from shorter searches, and Still can't find it? (Request this book, with the title
    filled in; WhatsApp).
  - Cart: You save; Saved for later (the wishlist's books not in the cart) with Move to cart.
  - Checkout on desktop: phone and name, city and area side by side; the summary with covers, edition and You save.
  - Book: the author card's photo, or initials. Author: Authors in the breadcrumb; Ask about their books on WhatsApp.
  - All categories: Find a category.
- [x] Desktop, second pass: Track's form on one row, the steps across the page (green as far as the order has got),
  Books and Delivering to in columns; Print on demand's dark hero, How it works as four cards, Example prices worked
  out from the current rates (the design's file specs and turnaround are the printer's facts, left out); Delivery's
  days per zone and a rate table (cities, not the staff-only zone names).
- [ ] Desktop, not built: phone-code sign-in.
- [x] Home: "From our shelves to your feed" (built 2026-12-24). Staff add posts in Admin → Social posts (a picture
  uploaded to the store, the post's link on Instagram, TikTok, YouTube or Facebook, and a few words). The home page
  shows the first six as pictures that open the posts, with buttons to the shop's pages from Store details, and leaves
  the section out until there is a post. Not embeds, so the page stays fast. Not built: "What readers say" (needs the
  shop's Google rating and chosen reviews).
- [x] The checkout's own header and footer (built 2026-12-24, Checkout.dc.html): on desktop the logo, Secure
  checkout and Questions? WhatsApp, with no menus or search; at every size a small footer with returns, delivery and
  privacy (each page once published) in place of the store's. Phones keep the checkout's back bar.
- [x] Compare the admin screens with the admin (2026-12-22). Done in this pass:
  - Dashboard: the design's eight figures (COD confirmed, print jobs printing, waiting for stock, new customers added).
  - Order: a breadcrumb with its number; the customer's other orders by the same number (delivered, refused at the
    door, cancelled), what staff weigh a COD order by.
  - Orders: Export CSV of the list on screen.
  - Categories: folded by department, books counted in a category and below it once each, Find a category.
  - Book editor: a breadcrumb with its title; Data check (on the store or why not, and each edition's missing ISBN,
    cover, weight and pages).
  - COD confirmation: each call that didn't settle an order (no answer, call back later, wrong number, with a note) is
    saved on its timeline; the queue shows the calls made, the last outcome, and flags (new customer, returning
    customer, refused before). Not built: the design's automatic WhatsApp confirmation and retry rules (we send no
    messages yet), and a "high value" flag (its amount is the shop's call).
  - Orders: filters (payment, city, the days placed, oldest or newest first), kept in the export; tick orders to print
    their packing slips, or, on the list to ship, hand them to one courier at once. Not built: "Mark packed" (no packed
    step in our orders), airway bills and booking through a courier's own system, the channel column.
  - Customers: everyone who has ordered, one per phone number: orders, spend on delivered orders, refusals, account or
    guest, latest order; search, city, refused and account filters, three orders, Export CSV; the chosen customer's
    details beside the list, with WhatsApp and View orders. "Prepay only" (chosen 2026-12-22): a number with 2 or more
    refused parcels can't pay on delivery; checkout says so and switches to bank transfer, and the list, the panel, the
    COD queue and the order page mark it. Staff record a refusal with "The parcel came back" on a shipped order. The
    design's checkbox in the customer's panel sets it by hand (2026-12-23): staff put any number on prepay, or lift it
    until another parcel comes back; the line under it says who and when. The design's Notes (2026-12-24): staff's
    notes on the number, saved with a button and shown on each of the customer's orders, above the call buttons, with
    who changed them last. Not built: WhatsApp opt-in (we send no messages yet), and "Print customers".
  - Print jobs: a board of the jobs being worked, one column per stage we have (to check, waiting for a new file,
    awaiting payment, printing, with the courier), oldest first; cards with files to check marked; delivered and
    cancelled jobs as lists. Chosen 2026-12-22: our stages, not the design's seven (no binding, quality check or ready
    to ship stages: that needs a migration and changes the customer's status page). Not built: the automatic file
    checks, "Override check", the production schedule, the selected job's panel beside the board (cards open the job).
  Already close: books list, settings. Not built: payment checks beside the receipt and bank-statement matching, and
  the reviews and homepage shelves pages.
- [x] Authors (admin authors.html, 2026-12-23): Upload photo; the list's Photo and Bio columns, and "No photo yet" and
  "No bio yet" to find the people missing one; the line under their name. Not built: Followed by readers.
- [x] Possible duplicates (admin authors.html, built 2026-12-24): above the people list, pairs that may be one person
  (the same name spaced or punctuated differently, the same Urdu name, names that sound alike, or a close spelling),
  the one with more books as the one to keep. Merge (asked first) moves the other's books, editions, page address and
  spellings to them; Swap keeps the other instead; Not the same stops suggesting the pair. People only: publisher
  duplicates aren't suggested yet.
- [x] Suppliers (not in the design; asked for 2026-12-23): where the shop buys each edition, staff only. A Suppliers
  list (name, contact person, phone, email, city, address, notes); each new edition names its supplier in the book
  editor, where "Buy from <publisher>" makes the publisher the supplier in one tap; the books list filters by supplier
  (or "No supplier yet", for the editions added before); the spreadsheet import has a Supplier column. Never on the
  store.
- [x] Reports (admin reports.html, 2026-12-24): the design's four figures, compared with the period before (sales,
  orders, print-on-demand sales, returned to origin). Also COD orders from placed to paid, how customers pay, returns
  by city (from 10 parcels sent), and the top books. Periods: last 30 days, this month, last 90 days (the design's
  "Last quarter"). Not built: Export.
- [x] Discounts (admin promotions.html, 2026-12-23): discount codes listed with their offer, minimum order, uses,
  dates and status, and the form beside them (percentage, fixed amount or free delivery; minimum order; the whole
  store or one category; days; uses per customer and in all; on or off). Not built: the Automatic sales and Free
  delivery tabs (sale prices are set per edition; free delivery comes from the zones' thresholds), "Selected books",
  "Exclude print-on-demand orders" (print jobs don't take codes), stacking offers, and bank card offers (no card
  gateway in v1).
- [x] Books and editions list (admin books.html): one card with the filters, cover thumbnails, the category trail,
  Publisher and Sale columns, stock set in place (refused if an order took a copy meanwhile), status pills, "Edit
  edition" opening that edition, and "Showing N–M of T". Books ticked (each, or every book on the page) can be hidden
  from the store or shown on it, moved to a category (their main one) or added to one, with what happened said
  (2026-12-23). Ticked books can be put on sale at a percentage off, every edition (rounded down to the rupee), or
  taken off sale (2026-12-24), and given a stock count, every edition the same (2026-12-28: asked first, saying how
  many of the books have several editions). Not built: ticking editions rather than books, and the bulk bar's Add to
  homepage shelf (the shelves are fixed lists today); the Category / Language / Format / Publisher / Missing data filters, the Editions only and Bulk edit grid views, and the import box on
  the list (import stays on its own page).
- [x] Settings (admin settings.html): store details in the design's three-column card; a Payments table showing what
  checkout offers now (cash on delivery from the delivery zones, bank transfer from the accounts; JazzCash and Easypaisa
  waiting for merchant accounts; cards not in v1); print on demand's state with a link to its rates. Not built: tabs
  (each part keeps its own page), WhatsApp and SMS messages (we send none yet), and staff roles (every staff account can
  do everything today).
