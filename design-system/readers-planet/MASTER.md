# Readers Planet design system (master)

The single source of truth for colour, type, spacing, motion and accessibility on the storefront and admin.
Built from the approved mockups (`design/`), checked with the `ui-ux-pro-max` skill on 15 Dec 2026.
Code uses the tokens in `apps/web/app/globals.css`, the only copy code may use; `apps/web/lib/design-tokens.test.ts`
checks every pair below against it. The mockups in `design/` keep their own copies of these values for reference;
they were brought in line on 15 Dec 2026 but hard-code values across many files and aren't tested. Never copy
hex values from a mockup; when they differ, `globals.css` wins.
Page-specific rules, when needed, go in `pages/<page>.md` and override this file.

## Direction

- **Style:** minimal and editorial: clean surfaces, high contrast, books and covers carry the colour.
  The skill's matching style is "Minimalism & Swiss Style" (low performance cost, low accessibility risk).
- **Density:** standard. **Motion:** subtle, purposeful, always with a reduced-motion fallback.
- **Brand:** navy ink, marigold accent, warm paper background. Serif headings for a bookshop feel; a Nastaliq face
  for Urdu.
- Not adopted from the skill's generated system: its green/orange palette and Rubik/Nunito Sans type (a generic
  e-commerce default that doesn't match the approved brand), and GSAP scroll reveals (a JavaScript animation
  library we don't need; CSS is enough and costs nothing on low-end Android).

## Colour

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `paper` | `#FBFBF9` | Page background | ink on paper 15.70:1 |
| `surface` | `#FFFFFF` | Cards, inputs, sheets | |
| `soft` | `#F0F2F6` | Secondary panels, notes | ink-3 on soft 6.79:1 |
| `ink` | `#172033` | Text, dark buttons, dark surfaces (header strip, footer, toasts) | |
| `ink-2` | `#3A4356` | Secondary text | 9.57:1 on paper |
| `ink-3` | `#4A5468` | Hints, captions | 7.35:1 on paper |
| `faint` | `#6B7280` | Struck-through old price, out-of-stock dot | 4.83:1 on white |
| `line` | `#E3E5EA` | Dividers (decorative) | |
| `line-strong` | `#C5CBD6` | Card borders, dividers (decorative) | |
| `input-border` | `#7A8599` | Borders of inputs, selects, steppers, option buttons, filter chips, drop zones | 3.72:1 on white, 3.59:1 on paper, 3.32:1 on soft (WCAG 1.4.11) |
| `marigold` | `#F2B33D` | Primary buttons, badges, accents | ink on marigold 8.75:1 |
| `marigold-soft` | `#FFF4DC` | Selected options, highlights | |
| `marigold-ink` | `#8A5A00` | Text on marigold-soft | 5.43:1 |
| `ok` | `#1E7B4F` | In stock, success | 5.25:1 on white |
| `ok-soft` | `#E3F1EA` | Background of a confirmed button (Added) | |
| `ok-ink` | `#14603A` | Text on `ok-soft` | 6.53:1 on ok-soft |
| `warn` | `#9A5C00` | On order, warnings | 5.38:1 on white, 4.80:1 on soft |
| `bad` | `#A32019` | Errors, out-of-stock notices, sale % | 7.56:1 on white |
| `bad-soft` | `#FBE7E5` | Background of the sale badge on a book page | 6.36:1 for bad on it |
| `pre` | `#2457A6` | Pre-order dot (beside its label) | 7.03:1 on white |
| `info` / `info-soft` | `#1D4A8F` / `#E3EDFB` | Admin badges for states in progress (with the courier, receipt sent) | 7.32:1 |
| `whatsapp` | `#17804A` | WhatsApp button (white text) | 4.97:1 |
| `shelf` | `#E8E1D3` | The shelf line under covers (decorative) | |
| `star` | `#C98A0B` | Rating stars (decorative: the number beside them is the information) | 2.85:1 on paper |
| `on-dark` | `#E6E9F0` | Text on the header strip and footer | 13.39:1 on ink |
| `marigold-light` | `#F2C66B` | Links on the header strip (Track order) | 10.12:1 on ink |
| `on-dark-2` | `#C9D0DD` | Secondary text on `ink` (hero, footer) | 10.50:1 on ink |
| `side` | `#121A2B` | The admin's sidebar | |
| `side-ink` | `#C9D0DD` | Links in the admin’s sidebar | 11.21:1 on side |
| `side-muted` | `#8A93A6` | Group names in the admin’s sidebar | 5.63:1 on side |
| `admin-bg` | `#F4F5F8` | The admin's page background | |
| `on-dark-border` | `#8C96AB` | Borders of ghost buttons on `ink` surfaces | 5.47:1 on ink |
| `focus` | `#A47020` | Focus outline on every surface except marigold fills | 4.12:1 paper, 4.27:1 white, 3.81:1 soft, 3.91:1 marigold-soft, 3.81:1 ink; only 2.30:1 on marigold |

Fixed during the check (the mockups used these; code must not): amber text `#B26A00` was 4.2:1 (now `warn`
`#9A5C00`); input borders in `#C5CBD6` were 1.6:1 (now `input-border`); a marigold focus ring on white was 1.9:1
(now the deep-amber `focus` outline below); chevrons `#8C96AB` were 2.97:1 (now `ink-3`).

Stock dots: `ok` in stock, `warn` on order, `pre` pre-order, `faint` out of stock, always beside their text label.
Fallback covers (books without a cover image) use the fixed palette in `apps/web/lib/covers.ts`, tested at 4.5:1 for
their text; like real cover art, they are content rather than interface colour.

Chevrons and other small icons use `ink-3` (7.35:1), not `input-border`, so retuning control borders never changes them.

Rules: never put raw hex in components, only tokens. `globals.css` resets Tailwind's stock palette (`--color-*: initial`),
so utilities like `text-amber-600` don't exist; a test checks the reset. Colour is never the only signal: stock states always have text
("In stock", "On order, about [N] weeks", with the real lead time from the catalog), and errors say what's wrong next to the field.

## Typography

| Role | Family | Weights | Sizes (mobile → desktop) |
|---|---|---|---|
| Headings, book titles | Literata (serif) | 600, 700 | h1 26–28 → 40; h2 20–22 → 28; card title 15–16 |
| Body, UI | Hanken Grotesk (sans) | 400–800 | body 16 (never below 16 in inputs); small 13–14; minimum 12 |
| Urdu | Noto Nastaliq Urdu | 500 | 1.1–1.2× the Latin size beside it, line-height 1.9 |

- Body line-height 1.5; headings 1.1–1.3. Tabular figures for prices and quantities.
- Fonts are self-hosted by `next/font` at build time; the Urdu face is not preloaded (protects LCP).

## Spacing, radius, elevation

- 4 px base (Tailwind's scale). Page gutter 16 px on phones, 24–32 px on desktop; max content width 1280 px.
- Radius: 6 px tags and chips' inner parts, 8 px small buttons, 10 px buttons and inputs, 12–14 px cards,
  16 px sheet tops, full for chips and avatars.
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
  The deep amber is at least 3:1 against every light and dark surface we use, but only 2.30:1 against marigold, so
  never place a focusable element flush on a marigold fill: the 2 px offset must land on paper, white, soft or ink.
  Where a field is joined to a marigold button (the search bar), ring the whole group with `:focus-within` and drop
  the field's own outline, so no part of the ring is drawn on marigold. Use `outline`, never `box-shadow`, for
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
| `--primary` / `--primary-foreground` | `marigold` / `ink` |
| `--secondary` / `--secondary-foreground` | `soft` / `ink` |
| `--muted` / `--muted-foreground` | `soft` / `ink-3` |
| `--accent` / `--accent-foreground` | `marigold-soft` / `ink` |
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
