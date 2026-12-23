---
layout: default
title: Grid
parent: CSS
nav_order: 7
---

# Grid

Flexbox gets things in a *line*. Grid gets them on a *plane*. When a layout has
rows **and** columns — a dashboard, a photo gallery, a page skeleton — Grid is
the engine, and its vocabulary is smaller than you fear.

In this chapter we'll size tracks on purpose, place items by line number and by
name, stop a 200-character URL from tearing a column open, and settle the
Grid-vs-Flexbox question in one sentence. The diagrams show what the browser is
actually drawing. Read it once for the shape, then work the practice section —
grid clicks into place the moment you break something on purpose.

## 7.1 Tracks: rows and columns defined up front

**The container declares the plane before any child exists.** That is the
mental shift from Flexbox: you don't size the items, you size the tracks and
let items fill them.

```css
.dashboard {
  display: grid;
  grid-template-columns: 240px 1fr 240px;   /* three columns */
  grid-template-rows: 64px 1fr;             /* two rows */
  gap: 16px;
}
```

```
┌──────────┬─────────────────────┬──────────┐
│  header  │       header        │  header  │   row 1: 64px
├──────────┼─────────────────────┼──────────┤
│          │                     │          │
│  sidebar │       main          │  aside   │   row 2: 1fr (rest
│          │                     │          │    of the height)
└──────────┴─────────────────────┴──────────┘
   240px           1fr              240px
```

`gap: 16px` is the gutter in both axes at once — one declaration, no margins
on the children.

**Explicit versus implicit tracks.** Rows and columns you write in
`grid-template-*` are *explicit*. Anything an item lands in beyond them is
*implicit* — sized by `grid-auto-rows` / `grid-auto-columns`, both defaulting
to `auto`. A mystery tall row at the bottom of a grid is almost always an
implicit row that grew to fit a late-arriving child.

**Units for tracks.**

| Unit | Meaning |
| --- | --- |
| `px` / `rem` | fixed size |
| `1fr` | a share of the *remaining* free space |
| `min-content` | the width of the widest unbreakable content |
| `max-content` | the width if nothing ever wrapped |
| `minmax(200px, 1fr)` | at least 200px, at most a fr share |
| `auto` | like `minmax(auto, auto)` — content-sized, grows |

Fixed units are for chrome you want stable — a 240px sidebar, a 64px header.
`min-content` is the "longest word wins" size: the track shrinks until the
longest unbreakable string defines it. `max-content` never wraps. `auto` sizes
to content, then grows when there is space to hand out.

```css
.demo { display: grid; grid-template-columns: min-content 1fr; gap: 8px; }
/* Cell 1 holds "internationalization", cell 2 a normal sentence
   Output: column 1 = width of "internationalization" (it cannot wrap),
           column 2 = whatever space is left */
```

**`fr` math: free space, then split by totals.** An `fr` claims what is *left
over*, never the whole container:

```css
.grid { display: grid; grid-template-columns: 200px 1fr 2fr; }
/* Output in an 1100px container: 200px fixed, 900px free,
   900 split 1:2 → 300px and 600px */
```

```
grid-template-columns: 200px 1fr 2fr;
200px fixed │  remaining split 1:2  →  ⅓ and ⅔ of what's left
```

The fixed one is honored; the frs share the rest. If fixed tracks exceed the
container, frs collapse to zero — resize the window past that and see it for
yourself (it's in the mistakes table below).

**`minmax()` is where Grid gets smart.** The killer responsive column:

```css
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 16px;
}
```

`auto-fill` creates as many 240px+ columns as fit; each grows to fill its row.
Widen the window → more columns. Narrow → fewer. **Zero media queries** for the
classic card grid.

```
auto-fill, 3 cards, very wide row:     auto-fit, same row:
┌─────┬─────┬─────┬──────────┐        ┌───────┬───────┬───────┐
│  c  │  c  │  c  │ (empty)  │        │   c   │   c   │   c   │
└─────┴─────┴─────┴──────────┘        └───────┴───────┴───────┘
cards keep their size, hole on right   empty track collapses, cards stretch
```

`auto-fill` keeps empty tracks alive when there'd be a gap; `auto-fit`
collapses them so the last row stretches. With few cards on a wide screen the
difference is plain, so pick one on purpose.

`repeat()` with fixed counts reads better too:

```css
grid-template-columns: repeat(3, 1fr);            /* exactly 3 equal columns */
grid-template-columns: repeat(3, minmax(0, 1fr)); /* safe version — see §7.4 */
```

## 7.2 Placing items

Items auto-flow into cells, row by row. You rarely need more than that — but
when you do, Grid gives you line numbers, `span`, and names.

**Auto-placement is the default, and it is fine.** Children fill cells in DOM
order; nothing is positioned by hand:

```
DOM order: A B C D E
┌───┬───┬───┐
│ A │ B │ C │
├───┼───┼───┤
│ D │ E │   │
└───┴───┴───┘
```

**Explicit placement uses lines, and lines are 1-based.**

```css
.header { grid-column: 1 / -1; }        /* span all columns (−1 = last line) */
.sidebar { grid-column: 1; grid-row: 2; }
.main { grid-column: 2 / 4; }           /* lines 2 through 4 (exclusive end) */
.hero { grid-area: 1 / 1 / 3 / 3; }     /* row-start / col-start / row-end / col-end */
```

```
 col A      col B      col C
   │          │          │          │
   1          2          3          4      ← column lines
```

The value is always `start-line / end-line`, and the end line is *exclusive* —
`2 / 4` covers columns B and C, not C alone. `-1` means the last line, so
`1 / -1` is "the whole row." `grid-area` packs the same idea into four values
in row/column order.

**Named lines read better than numbers six months later.**

```css
.dashboard {
  grid-template-columns: [sidebar-start] 240px [sidebar-end main-start] 1fr [main-end];
}
.sidebar { grid-column: sidebar; }      /* name pair: start to end */
```

A bracketed name is a line label. Two names in one bracket
(`[sidebar-end main-start]`) mean one line carries both — the sidebar ends
where main begins. `grid-column: sidebar` then reads "from `sidebar-start` to
`sidebar-end`," which nobody has to count fingers to verify.

**Spanning is done with line numbers or the `span` keyword.**

```css
.card { grid-column: span 2; }     /* take 2 columns worth of tracks */
.card { grid-row: span 2; }
```

`span` reads better when you don't care *which* lines — the item eats the next
two tracks from wherever auto-placement currently is.

**`grid-auto-flow: dense` fills holes — and that is a tradeoff.** Normally the
auto-placement cursor only moves forward, so a wide item leaves a gap when the
next item is too narrow to fit. `dense` lets the grid pull a *small* item up
into an earlier hole instead:

```css
.mosaic { display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-flow: dense; }
.mosaic .wide { grid-column: span 2; }
/* Output: small tiles backfill the gaps next to wide tiles —
   no empty cells in the mosaic */
```

Great for photo mosaics; dangerous for reading order (item order ≠ visual order
→ accessibility risk, same caveat as `order` in flexbox). If the DOM order
carries meaning — a feed, an article list, anything a screen reader walks —
leave `dense` off.

## 7.3 Grid areas — the layout you can read

The most satisfying way to define a page skeleton:

```css
.page {
  display: grid;
  grid-template-areas:
    "header header header"
    "sidebar main   aside"
    "footer footer footer";
  grid-template-columns: 240px 1fr 240px;
  grid-template-rows: auto 1fr auto;
  gap: 16px;
}

.header { grid-area: header; }
.sidebar { grid-area: sidebar; }
.main { grid-area: main; }
.aside { grid-area: aside; }
.footer { grid-area: footer; }
```

The quoted ASCII art **is** the layout:

```
grid-template-areas:
  "header  header  header"     ← row 1: auto height
  "sidebar main    aside"      ← row 2: 1fr, takes the slack
  "footer  footer  footer"     ← row 3: auto height
     ↑
  column lines: 240px | 1fr | 240px
```

Three rules the string must satisfy — break one and the browser drops the whole
declaration:

1. Every row must have the same number of names. A stray extra word
   invalidates `grid-template-areas` silently.
2. A named area must form a solid rectangle. No L-shapes, no diagonals. For a
   hole inside an area, use `.` as an empty cell name.
3. Names must match what children ask for in `grid-area:` exactly. When a cell
   seems to have vanished, a one-letter typo is the usual culprit.

Responsive reflow becomes a rewrite of the picture:

```css
@media (max-width: 800px) {
  .page {
    grid-template-areas:
      "header"
      "main"
      "aside"
      "sidebar"
      "footer";
    grid-template-columns: 1fr;      /* one column */
  }
}
```

```
        wide                        narrow (≤800px)
┌────────┬──────┬────────┐        ┌─────────┐
│ header │      │ header │        │ header  │
├────────┤      ├────────┤        ├─────────┤
│sidebar │ main │ aside  │        │  main   │
├────────┴──────┴────────┤        ├─────────┤
│        footer          │        │  aside  │
└────────────────────────┘        ├─────────┤
                                  │ sidebar │
                                  ├─────────┤
                                  │ footer  │
                                  └─────────┘
```

Same elements, same CSS, new arrangement — and it's self-documenting six months
later. This one media query uses `max-width` even in a mobile-first world: it
narrows a single *rule*, it doesn't build a desktop layout backwards. The base
stylesheet still contains only the phone version.

## 7.4 The `min-width: 0` rule, again

Grid children also default to `min-width: auto`, so a long word in a 1fr column
can blow the track wider than the grid:

```css
.grid > * { min-width: 0; }          /* or specifically the text-heavy cell */
```

And when you want truly equal columns that can't overflow:

```css
grid-template-columns: repeat(3, minmax(0, 1fr));
```

`1fr` alone means `minmax(auto, 1fr)` — auto minimum = content size, which can
exceed the track. `minmax(0, 1fr)` says "floor at zero." If you've ever seen a
grid column wider than its siblings for no reason, this is why.

```css
.grid { display: grid; grid-template-columns: repeat(3, 1fr); }
/* Put a 200-character unbroken URL in cell 1.
   Output: column 1 grows past its siblings and the grid overflows the page.
   Change the template to repeat(3, minmax(0, 1fr)) and re-run:
   Output: three equal columns again; the URL wraps or clips instead. */
```

Two doors into the same room: fix the *track* with `minmax(0, 1fr)`, or fix the
*item* with `min-width: 0`. A third door exists — any `overflow` other than
`visible` on the child also drops its automatic minimum, which is why
`overflow: hidden` sometimes "fixes" a mystery overflow. It also clips, so
prefer the first two.

## 7.5 Alignment — Grid has both axes on the container

```css
.grid {
  display: grid;
  place-items: center;         /* align + justify ITEMS in their cells */
  justify-content: center;     /* align the whole TRACKS set in the container */
  align-content: center;
}
```

Three levels of alignment, and mixing them up is the usual reason "nothing is
centered":

| Level | Properties | What moves |
| --- | --- | --- |
| Tracks inside the container | `justify-content`, `align-content` | the whole set of columns/rows |
| Every item inside its cell | `justify-items`, `align-items` (`place-items`) | each item, relative to its cell |
| One item inside its cell | `justify-self`, `align-self` (`place-self`) | just that item |

An item honors its own overrides:

```css
.card .thumb { justify-self: end; }    /* this one image hugs the cell's right */
.grid .banner { place-self: stretch; } /* overrides a container-wide center */
```

Flexbox's `justify`/`align` split (main vs cross) becomes: **`justify-*` =
columns (inline axis), `align-*` = rows (block axis)** — consistent with logical
properties ([chapter 3, §3.6](03-the-box-model.md)). Once that sentence is in
your head, every alignment property in CSS resolves the same way, in both
layout modes.

The default is `stretch`, which is why an empty `<div>` in a cell fills it. If
your items hug their content instead of filling the cell, look for a
`place-items: center` inherited from the container.

## 7.6 Nested grids and component patterns

Grid composes — a card can be its own grid, with no special syntax: any grid
item may declare `display: grid` itself, and its own `grid-template-*` applies
only inside that item.

```css
.card {
  display: grid;
  grid-template-areas:
    "thumb title"
    "thumb meta";
  grid-template-columns: 96px 1fr;
  gap: 12px;
}
.card img { grid-area: thumb; }
.card h3 { grid-area: title; }
.card .meta { grid-area: meta; }
```

The thumbnail spans both rows; title and meta stack beside it — the same
`grid-template-areas` trick at component scale. Two levels of nesting is
normal; five is a smell.

**Full-height equal rows** without hacks:

```css
.gallery {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-auto-rows: 1fr;     /* every implicit row equal */
}
```

`1fr` on *implicit* rows means "whatever rows show up, make them the same
size." In a container with a definite height they split it evenly; without one
they equalize to the tallest item. Either way: a tidy matrix, not one giant row.

**A form that aligns labels and inputs:**

```css
.form {
  display: grid;
  grid-template-columns: max-content 1fr;   /* label column sized to content */
  gap: 8px 16px;
}
.form label { justify-self: end; text-align: right; }
.form input { width: 100%; }
```

`max-content` grows the label track to the longest label. `gap: 8px 16px` is
row-gap then column-gap. Inputs stretch to fill their track by default —
`width: 100%` covers controls that don't stretch on their own.

## 7.7 Flexbox or Grid? The one-line rule

> **Grid for two dimensions (rows *and* columns). Flexbox for one dimension
> (a line of things, sized by their content).**

In practice: page skeletons and card grids → grid. Toolbars, navs, button rows,
anything where items size *each other* → flex. They compose freely — a grid cell
can be a flex container, and vice versa. Nobody uses only one. When you're
stuck, ask what you're laying out: a *region* with a neighbor, or a *queue* of
things sharing one line.

## Where this shows up in real projects

1. **App shells and dashboards.** Header, sidebar, main content, inspector —
   declared once as `grid-template-areas`, rearranged per breakpoint with a
   media query.
2. **Photo mosaics.** A four-column grid with `dense` flow and tiles that
   `span 2` gives a magazine-style mosaic with no absolute positioning and no
   JavaScript.
3. **Pricing pages.** Three plan cards in `repeat(3, minmax(0, 1fr))`, a
   feature-comparison table spanning `grid-column: 1 / -1`, and the "most
   popular" card raised with `transform: translateY(-8px)`.
4. **Card grids with zero media queries.** `repeat(auto-fill, minmax(240px,
   1fr))` on a blog index handles every screen width for you.
5. **Calendars.** Seven columns via `repeat(7, 1fr)`, one row per week, and the
   first of the month placed with `grid-column-start: 4`. Empty leading cells
   are just empty tracks.
6. **Complex forms.** The `max-content 1fr` label grid scales from four fields
   to forty and keeps every input's left edge on the same pixel.
7. **Documentation sites like this one.** A sticky table of contents in a narrow
   track, prose in a `minmax(0, 65ch)` track, and on-page nav on the right —
   three columns that collapse to one below the reading width.
8. **KPI rows on dashboards.** `repeat(auto-fit, minmax(220px, 1fr))` keeps
   four metric tiles in a row on a laptop and wraps them to two-by-two on a
   tablet without a media query.
9. **Article layouts.** A text column grid where pull-quotes and figures
   declare `grid-column: span 2` to break out of the measure.
10. **Marketing landing pages.** Hero band spanning full width, a logo wall of
    auto-fit cells, a three-up feature triptych — all rearranged by rewriting
    the areas string.

## Common mistakes

| Symptom | Why | Fix |
| --- | --- | --- |
| One column is wider than its siblings, for no reason | `1fr` = `minmax(auto, 1fr)` — the auto floor is content size | `repeat(3, minmax(0, 1fr))`, or `min-width: 0` on the item |
| A long URL overflows the grid; the page scrolls sideways | Grid items default to `min-width: auto` and won't shrink below content | `.grid > * { min-width: 0; }`, plus `overflow-wrap: anywhere` |
| `fr` columns collapse to zero at narrow widths | Fixed tracks already exceed the container; frs only divide *free* space | Make side tracks fluid too: `minmax(160px, 240px)` |
| An item is in the wrong cell, or two overlap | Line numbers are easy to miscount — `2 / 4` spans two tracks, not one | Count lines from 1; use `-1` for "the end"; use `span 2` for "two of them" |
| `grid-template-areas` seems to do nothing | Uneven rows or a non-rectangular area invalidates the declaration silently | Count names per row; keep areas rectangular; use `.` for holes |
| Gaps look twice as big — or `gap` does nothing | Margins *and* gap both apply; or the parent is a plain block container, and `gap` only works on grid, flex, multi-column | One mechanism: `gap` on a grid or flex parent, no child margins |
| Items hug their content instead of filling cells | The container sets `place-items: center`, overriding the `stretch` default | Remove it, or override per item with `place-self: stretch` |
| A child with `height: 100%` stays content-sized | Its row is `auto` — an indefinite height, so the percentage can't resolve | Give the row a definite size (`grid-template-rows: 1fr`) or let it stretch |
| Reading order broke after adding `dense` | `dense` reorders visually while the DOM keeps its order — screen readers follow the DOM | Drop `dense` for text and feeds; keep it for image grids |

## Practice

1. Recreate the `page` grid-areas skeleton from §7.3 with header, sidebar,
   main, aside, and footer. Resize: at 800px it reflows to one column *by
   rewriting the areas string*. Move `aside` above `main` in the narrow string
   and watch the reading order change.
2. Build the card grid with `repeat(auto-fill, minmax(240px, 1fr))`. Put three
   cards in it on a very wide window, then switch `auto-fill` to `auto-fit`.
   You should see a hole on the right disappear and the cards stretch — decide
   which look you want and why.
3. Place a hero with `grid-column: 1 / -1` and a sidebar with `grid-row: 2 / 4`.
   Then break it on purpose with `grid-column: 1 / 99`: implicit tracks appear,
   the grid grows extra columns of `auto` width and overflows. Fix it with
   `-1`.
4. Reproduce the `1fr` overflow: `repeat(3, 1fr)` with a 200-character
   unbroken string in cell 1. Confirm column 1 grows while 2 and 3 stay put,
   then fix it two ways — `minmax(0, 1fr)` and `min-width: 0` — and confirm
   both give three equal columns.
5. Style a real form with `max-content 1fr` and right-aligned labels. Add a
   textarea and a submit row spanning `grid-column: 1 / -1`. The inputs' left
   edges should stay locked in a straight line at every width.
6. Rewrite the §7.1 dashboard with *named lines* instead of line numbers, then
   do it a third way with `grid-template-areas`. Compare which version you
   could still edit in six months.
7. Build a calendar: `repeat(7, 1fr)` with weekday headers, then place a
   month's first day on its weekday with `grid-column-start`. You should see
   empty leading cells before day 1 — no filler `<div>`s required.

## Questions

1. What is the difference between `grid-template-columns` and
   `grid-auto-columns`, and which one sizes the row at the bottom that you
   never declared?
2. With `grid-template-columns: 200px 1fr 2fr` in an 1100px container and no
   gap, how wide is each track? Show the math.
3. Why can `1fr` produce a column wider than its siblings? Name two fixes and
   explain what each one changes.
4. What do `grid-column: 1 / -1` and `grid-area: 1 / 1 / 3 / 3` mean,
   respectively?
5. What three rules must a `grid-template-areas` string satisfy, and what
   happens when it doesn't?
6. When should you *not* use `grid-auto-flow: dense`, and why?
7. What is the one-line rule for choosing Grid over Flexbox? Give one example
   of each.

## Answers

1. **Explicit vs implicit sizing.** `grid-template-columns` declares the
   *explicit* tracks — the ones you drew on purpose. `grid-auto-columns` sizes
   *implicit* tracks: any column beyond the explicit grid, for example when an
   item says `grid-column: 1 / 99`. The unexplained row at the bottom of a
   grid is an implicit row, sized by `grid-auto-rows` (default `auto`).

    ```css
    .grid {
      grid-template-columns: 200px 1fr;   /* explicit: 2 tracks */
      grid-auto-columns: 120px;           /* implicit: 120px each */
      grid-auto-rows: 64px;
    }
    /* Output: child 3+ lands in a 120px × 64px implicit track */
    ```

2. **Free space, split by fr totals.** The fixed track is honored first:
   `1100px − 200px = 900px` free. The frs total `1 + 2 = 3`, so thirds:
   `1fr = 300px`, `2fr = 600px`.

    ```css
    .grid { display: grid; grid-template-columns: 200px 1fr 2fr; }
    /* Output at 1100px wide: 200px | 300px | 600px
       Output at 600px wide:  200px | 133px | 267px
       Output at 150px wide:  200px | 0px   | 0px  (fixed exceeds container) */
    ```

3. **The automatic minimum.** `1fr` is really `minmax(auto, 1fr)`: the track
   may shrink, but never below its content's minimum size. One cell holding an
   unbreakable string drags its whole track wider than the rest. Fixes:

    ```css
    /* Fix 1 — on the track: floor the minimum at zero */
    .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }

    /* Fix 2 — on the item: remove its automatic minimum size */
    .grid > * { min-width: 0; }

    /* Fix 3 — on the item: any non-visible overflow does it too,
       but it also clips, so use it knowingly */
    .grid .cell { overflow: hidden; }
    ```

4. **Line syntax.** `grid-column: 1 / -1` means start at line 1, end at the
   last line — the item spans every column. `grid-area: 1 / 1 / 3 / 3` packs
   row-start / column-start / row-end / column-end: rows 1–2 and columns 1–2
   (a 2×2 block), end lines exclusive.

    ```
        col1     col2     col3
          │        │        │        │
    row1 ─┼────────┼────────┼────────┤
          1        2        3        4   ← lines
    row2 ─┼────────┼────────┼────────┤
          │        │        │        │
          5        6        7        8   ← row lines
    grid-area: 1 / 1 / 3 / 3  covers rows 1–2 × cols 1–2
    ```

5. **Three rules.** (a) Every row of the string has the same number of names;
   (b) each named area forms a solid rectangle — no L-shapes; (c) names in
   `grid-area:` match the defined areas exactly. Break any of them and the
   browser treats the whole `grid-template-areas` declaration as invalid and
   drops it silently — the grid falls back to auto-placement, which looks like
   the feature "just doesn't work."

    ```css
    /* INVALID — row 1 has 3 names, row 2 has 2 */
    grid-template-areas:
      "header header header"
      "sidebar main";

    /* INVALID — "nav" makes an L around "main" */
    grid-template-areas:
      "nav  nav  side"
      "nav  main side";

    /* VALID — the hole is an empty cell */
    grid-template-areas:
      "nav   .     side"
      "nav   main  side";
    ```

6. **When dense reorders meaning.** `dense` makes the *visual* order differ
   from the *DOM* order whenever a small item backfills an earlier hole. For a
   photo mosaic that's cosmetic. For a feed or a list of results it's an
   accessibility bug — the user hears item 7 and then sees it appear next to
   item 2. The same rule as `order` in flexbox: reorder decoration, never
   content.

    ```css
    .mosaic { grid-auto-flow: dense; }   /* fine: images, no reading order */
    .feed   { grid-auto-flow: dense; }   /* bad: DOM order is the story */
    ```

7. **Two dimensions vs one.** Grid for regions with rows *and* columns — page
   skeletons, card grids, calendars, dashboards. Flexbox for a single line of
   things that size each other — nav bars, toolbars, button groups. And they
   nest: a grid cell holding a flex row of icons is an ordinary thing to write.

    ```css
    /* Grid: the page is a plane */
    .page { display: grid; grid-template-columns: 240px 1fr; }

    /* Flex: the toolbar is a line */
    .toolbar { display: flex; gap: 8px; align-items: center; }
    ```

## What you know now

- Track sizing: `px`, `fr`, `auto-fill`/`auto-fit`, `minmax()` — and the
  zero-media-query responsive grid.
- Explicit placement, line numbers, `span`, and named `grid-template-areas`.
- Explicit vs implicit tracks (`grid-auto-rows`), and why `dense` flow is a
  tradeoff.
- The `minmax(0, 1fr)` fix for runaway content, plus `min-width: 0`.
- Alignment on all three levels, and when to pick grid over flex (and vice
  versa).

Next: [Responsive design](08-responsive-design.md) — making all of the above
survive a phone, a ultrawide monitor, and everything between.
