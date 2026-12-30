# Readers Planet design system (master)

The single source of truth for colour, type, spacing, motion and accessibility on the storefront and admin.
Code uses the tokens in `apps/web/app/globals.css`, the only copy code may use; `apps/web/lib/design-tokens.test.ts`
checks every pair below against it. Never copy hex values from a mockup; when they differ, `globals.css` wins.
Page-specific rules, when needed, go in `pages/<page>.md` and override this file.

The store was redesigned in December 2026 ("Every book is a world"): the owner approved each page as a local prototype,
and pages move over one PR at a time. The mockups in `design/customer/` show the look before that; `design/admin/` is
still current, because **the admin keeps its earlier look** (its own palette below, its button corners and Literata).

## Direction

- **Style:** a library drawn in ink. White pages, thin rose lines, flat pale colour, and drawings of things that belong to
  reading: shelves, a ladder, a lamp, books. No 3D shading, no space scenes, nothing childish.
- **Colour:** pomegranate leads and rose supports. Pomegranate is for what you press, ranks and Urdu names; rose, mixed
  from the same red, is for lines, tags and the odd band. Pages stay mostly white: large pale tints of red read as pink.
- **Books carry the rest of the colour.** They stand at a slight angle (`StandingBook`), and those in Urdu, Arabic or
  Persian have their spine on the right, where they are bound.
- **Density:** standard. **Motion:** subtle, purposeful, always with a reduced-motion fallback.

## Drawings

- One hand: every drawing comes from the same pen as the hero (thin, slightly wobbly rose or plum line, flat fill).
- They are picture files (`apps/web/assets/art`, WebP), so they cost no script. Decorative ones have empty alt text.
- The hero is a still picture first (the page's largest paint). A small silent film of it follows once the page is
  quiet (`public/art`, H.264, 760 or 1120 px); it has a pause button, and never loads for people who turn motion off, on
  a data saver or on a slow connection (`apps/web/lib/hero-film.ts`). A changed film gets a new version in its name.

### The bookcase

The home page's "Pick a world" (`components/store/home/bookcase*.tsx`) shows the category tree as books, spine out.

- A department is a thick rose volume; its shelves stand beside it as white books, with an upright between departments.
  Names are live text over drawn spines (`assets/art/bookcase`), sized by length in `lib/bookcase.ts`. A new category
  needs no artwork: it gets a spine, an emblem and an icon by itself.
- Every spine is a plain link. Pointing takes its book down; clicking opens it, turns the pages and goes to the
  category; a second click skips. A tap takes it down with Open and Put it back. The keyboard moves along the shelf with
  the arrows and never covers the focused spine. With reduced motion a click goes straight there.
- The book you hold loads only once the shelf is near, and flies back when the page scrolls.
- `spines.webp` holds all the spines side by side: a changed picture also changes `FACES` in
  `lib/bookcase.ts` and its size in `bookcase.module.css` (a test compares them).

### Category pages

`components/store/listing/open-book.tsx` heads every category page, and All books.

- An open book: the title page on the left (name, number of books, the department's drawing), its Contents on the right.
  Phones show the title page, with the Contents as a row of buttons under it.
- `lib/contents.ts` decides what the Contents list: the shelves inside; from a shelf, also the way back up; for a shelf
  with nothing inside, its neighbours; for a department with no shelves, the other departments.
- The book is one drawing stretched by `border-image`; only its plain middle grows. The title is set as large as lets
  its longest word fit one line and all of it three (`titleFit`, from the font's measured letter widths: a new headline
  font needs new ones).
- Drawings are in `assets/art/category`, 260 × 220 at twice the size. A department without one gets the pile of books.
- Books in a listing stand on oak boards (`.on-board` in `globals.css`). An empty list is an empty board with dashed gaps.
- Filters: Availability, Language, Format and Price start open; the long ones (rating, author, publisher, offers) start
  folded unless in use.

### The book page

The book stands on a reading table as a real box (`components/store/book/stage/`), sized by its styles, so the server
draws it right before any script runs.

- Dragging it, or "See the back", turns it. Its cover is the edition's own, or our typographic one; the back has the
  start of the description. With a photographed cover the spine and the back take the colours of its left edge.
- "Look inside" opens it, only when staff added sample pages: their pages, never drawn ones. "Larger" shows one full
  size. A book with none only turns. `lib/book-pages.ts` puts the pages on leaves and names what is open.
- Books read from the right are bound on the right: spine, turning, pages, arrows and arrow keys follow.
- A hardback is thicker, and its covers reach past the pages.
- The table, lamp and pile of books are pictures at the sides (`assets/art/book`), so the scene fits any width.
- Every other edition is a card with its price and stock (`edition-cards.tsx`). Details are on a drawn catalogue card.
- On phones the price and Add to cart stay on the first screen: the scene gives way on short ones.
- The added book's cover flies to the cart. With reduced motion nothing flies, and the book turns and opens at once.

### Cart, checkout and order

One order, drawn three times (`components/store/checkout/`, pictures in `assets/art/checkout`): the books stand on the
library's trolley, go into a parcel, and the parcel comes back closed on the order page. Each drawing repeats what the
page says in words, so it is one picture with one line for screen readers.

- **Trolley** (`trolley.tsx`): every book of the cart, on two shelves (`lib/trolley.ts`). Books are set down and rise off
  as the cart changes; pointing at a line lifts its book; Checkout rolls it away without holding up the page. Empty, it
  has dashed gaps.
- **Slip** (`slip.tsx`): the order's sums on torn paper, the same in the cart, at checkout and on the order page. One
  drawing stretched by `border-image`. It is the only summary: no boxes beside it.
- **Parcel** (`parcel.tsx`): the label is written as the address is typed, smaller for a long one (`lib/parcel.ts`), with
  a ribbon for gift wrap. Placing the order packs and closes it, about a second, while the order is sent. On the order
  page it is stamped with how the order is paid; a cancelled or returned order shows no parcel.
- Checkout's steps are numbered, since they are a sequence. A number becomes a tick when its step would be accepted
  (`lib/checkout-steps.ts`, the order's own rules).
- The order page's four steps use the home page's drawings: ticked, ringed now, pale to come. Cancelled and returned
  orders keep the timeline.
- On phones the total and the main button stay at the foot of the screen, with what stands in the way of the order.

### Search results

`components/store/listing/search-drawer.tsx` heads the results: a drawer of the library's card catalogue, pulled open.

- The words searched for are on the drawer's label, which grows with them. On phones "Results for" is a small line above.
- The authors found stand in it as cards, most books first, six at most. Each leads to that author's own page; the
  Author filter is for narrowing these results.
- Filters, sort and the books on their boards are the category pages' own.

### Order tracking

`components/store/checkout/date-card.tsx`: the date card of a library book, in its pocket inside the back cover.

- Finding an order slides its card out, and each step's date is stamped, one after the other. A step still to come has a
  dotted place for its stamp. A step under way says Now; one we still wait for says Next.
- The pocket's label says who and where to, and changes when the order is delivered or cancelled.
- `journey()` in `lib/tracking.ts` gives the steps with their times; the order page's drawings use the same.

### Sign in and the account

The account is a reader's card (`components/store/account/reader-card.tsx`), a library's membership card.

- At sign in it stands on the library's counter (`sign-in-desk.tsx`), and the name and email are written on it as they are
  typed. The password never is. A forgotten password has the same desk.
- The account's menu is that card, then a pile of books lying down: a spine for each page, the open one pomegranate and
  pulled out (`account-nav.tsx`). Phones have a row of buttons, slid to the open one.
- Orders show their books standing on a board and where they have got to as a stamp (`status-stamp.tsx`): red under way,
  green once it has arrived, grey when it won't. Print jobs have the same stamp.
- An address is the label of a parcel on brown paper, as checkout writes it.
- The wishlist's books stand on oak boards, as in listings.
- A drawing that is stretched and tilted needs its own colour under it: its nine pieces don't quite meet.

### Authors

An author's page opens with a book's dust jacket laid flat (`components/store/author/jacket.tsx`): their photograph on its
flap, and beside it their name and "About the author", where books have them.

- The photograph is a print with a white border, held by four paper corners, in its own colours. It is cropped 5:6 from the
  foot, so a square photo loses a little at the sides. Without one, their initials in pomegranate on rose; with no text
  either, the jacket is smaller. The same print, without corners, is in Readers also like; a small round one is in lists.
- The flap opens from behind as the page does, once. Phones have the flap alone, with the spine as a strip at its side.
- A series stands on a shelf in reading order, each book's place on a label on the board (`series-shelf.tsx`).
- Authors A–Z is the index at the back of a book: a face, a name, dots and a number. Its letters are an encyclopaedia on a
  shelf, a volume each (`letter-shelf.tsx`).

### Help, delivery and requests

The help pages and Delivery are one reader's guide (`components/store/guide/guide.tsx`): a page of paper, with an index
tab at its side for every other page, the open one pomegranate. Phones have one tab above the page, Help topics.

- Delivery has a parcel for each zone: where it goes and how long it takes on its label (`zone-parcels.tsx`).
- At the foot of each page is the enquiry desk's bell, with how to ask the shop.
- Request a book has a shelf with a gap where the book would stand (`request-desk.tsx`). Its outline takes the title and
  author as they are typed; once the request is sent, it is a red book. It only repeats the form, so screen readers skip it.
- The admin's preview of a help page keeps its own look (`HelpBody`, `look`).

### Print on demand

The page is a binder's bench with the customer's book on it (`components/store/print/bench.tsx`), redrawn with every
choice: its size and thickness to scale against the rule on the bench, its binding, paper and finish, one of its inside
pages at its left, and the other copies in a pile at its right. The title goes on the cover as it is typed.

- It is the one drawing made in the browser. `lib/ink.ts` is the pen the other drawings are made with, and
  `lib/print-book.ts` the book's shapes. The same seed draws the same line, so the server's drawing and the browser's agree.
- A change glides for 280 ms, or happens at once for people who ask for less motion (`lib/use-glide.ts`).
- Its thickness is a picture's: no number of it is shown.
- Desktop keeps the bench and the price's slip beside the choices and the form. Phones keep the bench at the top while
  the choices go by; the price and the form then cover it. On a screen under 700 px tall it scrolls away.
- Example prices are the books themselves on a shelf, each drawn from what its price is for (`printed-book.tsx`). A job's
  own page has its book too.
- A file to send is an empty place for a sheet, dashed until there is one (`file-field.tsx`).

### Customers' reviews

A review is a bookshop's shelf card (`components/store/reviews/review-card.tsx`): it hangs from the edge of an oak shelf on
a red clip, with drawn stars, the customer's words, their first name and city, and "Verified buyer" stamped on it. The
shop's reply is a rose note tucked under it.

- The book page has one shelf with the newest three, long words cut with Read more; phones slide it sideways. The reviews
  page has as many shelves as it needs, in the order of the sort, every word shown.
- Cards are as tall as what is written on them. The clip sits a little to one side or the other; the card is never tilted,
  so it stays easy to read.
- The summary's bars are books lying down, as long as each number of stars' share.
- Writing one, the book stands on the shelf and its card fills in below as the customer writes (`review-form.tsx`).
- Only real, published reviews: with none, the page says so and invents nothing.

### Pages with nothing on them

`EmptyPage` (`components/store/empty/`): what happened and the ways on at the left, a drawing at the right; on phones the
drawing comes first. Never only an apology: every one has a button, a search or a request form.

- **Empty wishlist:** a book whose pages curl into a heart, then new releases whose hearts can be tried at once.
- **Nothing found:** a magnifying glass over a gap in a shelf, the search box with the same words, and Request this book.
  With closest matches, those come first: phones go without the drawing.
- **No such page:** a giant book with page 404 torn out, and someone climbing up to catch it.
- An empty cart is the trolley; an empty listing is the board with dashed gaps. A list in the account that has nothing
  yet uses one of the home page's small drawings on a rose panel (`account-empty.tsx`).
- The drawings (`scenes.tsx`) are layers of pictures (`assets/art/empty`) moved by styles alone. Each plays once, in
  under five seconds, and then rests: anything that moves longer needs a pause button. Without motion they are still.
- A page with its own search box (`data-own-search`) hides the header's: one search on a page.
- An address with no page at all is drawn by the server (`app/global-not-found.tsx`), so it works without
  scripts.
- Urdu words in a headline are set in the Urdu face, smaller and with twice the line height.

## Colour

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `paper` / `surface` | `#FFFFFF` | Page background / cards, inputs, sheets | ink on it 16.95:1 |
| `soft` | `#FDF1F2` | The footer, the tinted shelf, notes | ink-3 on soft 6.51:1 |
| `ink` | `#2E151B` | Text, dark buttons, toasts | |
| `ink-2` | `#4B3038` | Secondary text | |
| `ink-3` | `#69515A` | Hints, captions, small icons | 7.18:1 on paper |
| `faint` | `#7D636C` | Struck-through old price, out-of-stock dot | 5.42:1 on white |
| `line` | `#F2E1E3` | Dividers (decorative) | |
| `line-strong` | `#DFA3AA` | Edges of quiet buttons and cards (decorative) | |
| `input-border` | `#96707A` | Borders of inputs, selects, steppers, option buttons, filter chips, drop zones | 4.29:1 on white, 3.89:1 on soft, 3.68:1 on brand-soft (WCAG 1.4.11) |
| `brand` | `#CC2B3E` | Pomegranate: primary buttons (white text), the cart, ranks, Urdu names, icons that lead | white on it 5.27:1; as text 5.27:1 on white, 4.78:1 on soft |
| `brand-strong` | `#AE1F31` | Primary buttons under the pointer | white on it 6.91:1 |
| `brand-soft` | `#FCE9EB` | Selected options, highlights, the print band | ink-3 on it 6.15:1 |
| `brand-ink` | `#8E1626` | Text on brand-soft and rose | 6.99:1 on rose |
| `rose` | `#FAD9DD` | Tags | |
| `rose-line` | `#D68F98` | Drawn lines, the ring of the logo's planet (decorative) | |
| `ok` / `ok-soft` / `ok-ink` | `#12805C` / `#E6F4EC` / `#0D5F44` | In stock, success / a confirmed button (Added) / its text | 4.92:1 on white; 6.76:1 |
| `warn` | `#9A5C00` | On order, warnings | 5.38:1 on white, 4.88:1 on soft |
| `bad` / `bad-soft` | `#A81B2E` / `#FAD9DD` | Errors, sale % / the sale badge | 7.34:1 on white, 5.60:1 on bad-soft |
| `pre` | `#2457A6` | Pre-order dot (beside its label) | 7.03:1 on white |
| `info` / `info-soft` | `#1D4A8F` / `#E3EDFB` | Admin badges for states in progress | 7.32:1 |
| `whatsapp` | `#17804A` | WhatsApp button (white text) | 4.97:1 |
| `shelf` | `#C8A27C` | Light oak: shelf boards (decorative) | |
| `star` | `#C98A0B` | Rating stars (decorative: the number beside them is the information) | |
| `on-dark` / `on-dark-2` / `brand-light` | `#FBE9EB` / `#E8CFD4` / `#F3B3BA` | Text, secondary text and links on `ink` | 14.49, 11.54, 9.66:1 |
| `on-dark-border` | `#B08A93` | Borders of ghost buttons on `ink` | 5.57:1 on ink |
| `focus` | `#D0374A` | Focus outline on every surface except brand fills | 4.85:1 white, 4.40:1 soft, 4.16:1 brand-soft, 3.49:1 ink |

### The admin's palette

Pages under `/admin` carry `data-admin`, and `:root:has([data-admin])` in `globals.css` gives them the colours the whole
site had before the redesign: warm paper `#FBFBF9`, navy ink `#172033`, a marigold `brand` `#F2B33D` with ink text on
it, amber focus `#A47020`, 10 px button corners and Literata headlines. The tests pin every value. `side`, `side-ink`,
`side-muted` and `admin-bg` are used only there.

Stock dots: `ok` in stock, `warn` on order, `pre` pre-order, `faint` out of stock, always beside their text label.
Fallback covers (books without a cover image) use the fixed palette in `apps/web/lib/covers.ts`, tested at 4.5:1 for
their text; like real cover art, they are content rather than interface colour.

Chevrons and other small icons use `ink-3` (7.18:1), not `input-border`, so retuning control borders never changes them.

Rules: never put raw hex in components, only tokens. `globals.css` resets Tailwind's stock palette (`--color-*: initial`),
so utilities like `text-amber-600` don't exist; a test checks the reset. Colour is never the only signal: stock states always have text
("In stock", "On order, about [N] weeks", with the real lead time from the catalog), and errors say what's wrong next to the field.

## Typography

| Role | Family | Weights | Sizes (mobile → desktop) |
|---|---|---|---|
| Headings, book titles | Fraunces (serif, variable; SOFT 50) | 620–650, 700 | home h1 44 → 80, other h1 26–28 → 40; h2 on redesigned pages 27–29 → 34–40, others 20–22 → 28; card title 16.5 → 17.5 |
| Body, UI | Hanken Grotesk (sans) | 400–800 | body 16 (never below 16 in inputs); small 13–14; minimum 12 |
| Urdu | Noto Nastaliq Urdu | 500 | 1.1–1.2× the Latin size beside it, line-height 1.9 |

- Body line-height 1.5; headings 1.1–1.3. Tabular figures for prices and quantities.
- Fonts are self-hosted by `next/font` at build time; the Urdu face is not preloaded (protects LCP).

## Spacing, radius, elevation

- 4 px base (Tailwind's scale). Page gutter 16 px on phones, 24–32 px on desktop; max content width 1280 px.
- Radius: full for buttons, chips and the search box; 6 px tags, 14 px form fields, 16 px small cards, 22–32 px large
  cards and bands. Form fields are 54 px tall. The admin keeps its 10 px buttons and 48 px fields (`--button-radius`,
  `--field-*` in `globals.css`).
- Elevation: borders first; shadows only for floating layers (sheets, drawers, toasts, the WhatsApp button).
  No `backdrop-filter` blur on large or always-visible surfaces (costly on low-end Android).

## Interaction and motion

- Touch targets at least 44 × 44 px (48 for primary actions), with 8 px or more between targets.
- Press feedback: scale to 0.97 over 160 ms. Sheets and drawers: transform only, 400–420 ms,
  `cubic-bezier(.32, .72, 0, 1)`. Toasts 350 ms. Nothing animates width, height or layout.
- `prefers-reduced-motion: reduce` turns transitions and animations off.
- Cart and filter sheets on mobile; the product page's sticky buy bar appears only after the main Add to cart
  button scrolls away. No entry popups.
- Focus is always visible, on any surface, with no opt-in class: `outline: 3px solid focus; outline-offset: 2px`.
  The store's focus red is at least 3:1 against every light and dark surface we use, but not against the brand red, so
  never place a focusable element flush on a brand fill: the 2 px offset must land on paper, white, soft or ink.
  Where a field is joined to a brand button (the search box), ring the whole group with `:focus-within` and drop
  the field's own outline, so no part of the ring is drawn on the button. Use `outline`, never `box-shadow`, for
  focus: components use box-shadow for elevation, and it would silently replace a shadow-based ring.
  Inside clipped rows (for example search suggestions) use an inset outline (`outline-offset: -3px`). Controls that
  float on images or cover art (the wishlist button) use `outline-offset: 0`, so the ring sits against the control
  itself, whatever the image behind it.

## Urdu and right-to-left

- The interface is English (left to right). Urdu titles and names appear inline with `lang="ur" dir="rtl"` on the
  element, in the Nastaliq face. Don't mirror layouts for them.
- Never truncate Urdu mid-word with CSS `text-overflow` on a single line; clamp whole lines instead.
- Search accepts Urdu script and Roman Urdu.

## Components (shadcn/ui mapping)

When shadcn/ui is added (`apps/web`, pinned CLI), its variables map to these tokens:

| shadcn | Token |
|---|---|
| `--background` / `--foreground` | `paper` / `ink` |
| `--card`, `--popover` / `--card-foreground` | `surface` / `ink` |
| `--primary` / `--primary-hover` / `--primary-foreground` | `brand` / `brand-strong` / `surface` (admin: `ink`) |
| `--secondary` / `--secondary-foreground` | `soft` / `ink` |
| `--muted` / `--muted-foreground` | `soft` / `ink-3` |
| `--accent` / `--accent-foreground` | `brand-soft` / `ink` |
| `--destructive` | `bad` |
| `--border` / `--input` / `--ring` | `line` / `input-border` / `focus` |
| `--radius` | 10 px |

Our token names deliberately avoid shadcn's (`muted`, `ring`, `border`, `input`, `background`…): shadcn writes
`--color-<name>: var(--<name>)` for those, and its `muted` is a background colour while ours was a text colour.
When adding a shadcn component, also remove its `outline-none` and `focus-visible:ring-*` classes: shadcn draws focus
as a semi-transparent box-shadow, which fails 3:1 and is the box-shadow pattern ruled out above. The global
`:focus-visible` outline then applies.

## Pre-delivery checklist (every UI PR)

- [ ] Text contrast 4.5:1, UI edges and icons 3:1 (use the tokens above; `apps/web` tests check the pairs)
- [ ] Visible focus on every interactive element; keyboard reaches everything
- [ ] Touch targets 44 px or more; no hover-only actions
- [ ] Labels on every field; errors next to the field
- [ ] No emoji as icons; SVG icons with `aria-hidden` when decorative, labels when alone
- [ ] Reduced motion respected
- [ ] No horizontal scroll at 375, 390, 768, 1024 and 1440 px
- [ ] Price and Add to cart on the first mobile screen of a product page
- [ ] No invented store facts (prices, stock, delivery times, review counts, return terms)
- [ ] `web-design-guidelines` audit run and findings fixed or justified
