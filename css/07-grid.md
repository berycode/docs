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

## 7.1 Tracks: rows and columns defined up front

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

**Units for tracks:**

| Unit | Meaning |
| --- | --- |
| `px` / `rem` | fixed size |
| `1fr` | a share of the *remaining* free space |
| `min-content` | the width of the widest unbreakable content |
| `max-content` | the width if nothing ever wrapped |
| `minmax(200px, 1fr)` | at least 200px, at most a fr share |
| `auto` | like `minmax(auto, auto)` — content-sized, grows |

**`fr` math:** free space = container − fixed tracks, then split by fr totals.

```
grid-template-columns: 200px 1fr 2fr;
200px fixed │  remaining split 1:2  →  ⅓ and ⅔ of what's left
```

Two frs and a fixed column: the fixed one is honored, the frs share the rest.
If fixed tracks exceed the container, frs collapse to zero — resize the window
past that and you'll see it.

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
classic card grid. (`auto-fill` keeps empty tracks alive when there'd be a gap;
`auto-fit` collapses them so the last row stretches — both worth trying.)

`repeat()` with fixed counts reads better too:

```css
grid-template-columns: repeat(3, 1fr);          /* exactly 3 equal columns */
grid-template-columns: repeat(3, minmax(0, 1fr));/* safe version — see §7.4 */
```

## 7.2 Placing items

Items auto-flow into cells, row by row. You can place them explicitly:

```css
.header { grid-column: 1 / -1; }        /* span all columns (−1 = last line) */
.sidebar { grid-column: 1; grid-row: 2; }
.main { grid-column: 2 / 4; }           /* lines 2 through 4 (exclusive end) */
.hero { grid-area: 1 / 1 / 3 / 3; }     /* row-start / col-start / row-end / col-end */
```

Grid lines are numbered **1-based**, and `-1` means the last line — so `1 / -1`
is "the whole row." With named lines it gets readable:

```css
.dashboard {
  grid-template-columns: [sidebar-start] 240px [sidebar-end main-start] 1fr [main-end];
}
.sidebar { grid-column: sidebar; }      /* name pair: start to end */
```

Auto-placement has a flow mode worth knowing: `grid-auto-flow: dense` lets the
grid pull a *small* item up into an earlier hole instead of leaving a gap. Great
for photo mosaics; dangerous for reading order (item order ≠ visual order →
accessibility risk, same caveat as `order` in flexbox).

Spanning is done with line numbers or the `span` keyword:

```css
.card { grid-column: span 2; }     /* take 2 columns worth of tracks */
.card { grid-row: span 2; }
```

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

The quoted ASCII art **is** the layout. Responsive reflow becomes a rewrite of
the picture:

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

Same elements, same CSS, new arrangement. This is the pattern that replaces
dozens of positioning hacks — and it's self-documenting six months later.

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

## 7.5 Alignment — Grid has both axes on the container

```css
.grid {
  display: grid;
  place-items: center;         /* align + justify ITEMS in their cells */
  justify-content: center;     /* align the whole TRACKS set in the container */
  align-content: center;
}
```

Inside a cell, an item also honors its own `justify-self` / `align-self`:

```css
.card .thumb { justify-self: end; }   /* this one image hugs the cell's right */
```

Flexbox's `justify`/`align` split (main vs cross) becomes: **`justify-*` =
columns (inline axis), `align-*` = rows (block axis)** — consistent with logical
properties ([chapter 3, §3.6](03-the-box-model.md)).

## 7.6 Nested grids and component patterns

Grid composes — a card can be its own grid:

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

**Full-height equal rows** without hacks:

```css
.gallery {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-auto-rows: 1fr;     /* every implicit row equal */
}
```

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

## 7.7 Flexbox or Grid? The one-line rule

> **Grid for two dimensions (rows *and* columns). Flexbox for one dimension
> (a line of things, sized by their content).**

In practice: page skeletons and card grids → grid. Toolbars, navs, button rows,
anything where items size *each other* → flex. They compose freely — a grid cell
can be a flex container, and vice versa. Nobody uses only one.

## 7.8 Try it

1. Recreate the `page` grid-areas skeleton. Resize: at 800px it reflows to one
   column *by rewriting the areas string*. Marvel briefly, then change it.
2. Build the no-media-query card grid with `repeat(auto-fill, minmax(240px,
   1fr))`. Compare `auto-fill` vs `auto-fit` with few cards on a wide screen.
3. Place a hero `grid-column: 1 / -1` and a sidebar `grid-row: 2 / 4`. Break
   the layout on purpose with `grid-column: 1 / 99` and see the implicit tracks
   appear.
4. Reproduce the `1fr` overflow: a grid with `repeat(3, 1fr)` containing a cell
   with a 200-character unbroken string. Fix it with `minmax(0, 1fr)`.
5. Style a real form with `max-content 1fr` and aligned labels. Compare with a
   float-based form from the early 2000s if you can find one.

## What you know now

- Track sizing: `px`, `fr`, `auto-fill`/`auto-fit`, `minmax()` — and the
  zero-media-query responsive grid.
- Explicit placement, line numbers, `span`, and named `grid-template-areas`.
- The `minmax(0, 1fr)` fix for runaway content.
- Alignment on both axes, and when to pick grid over flex (and vice versa).

Next: [Responsive design](08-responsive-design.md) — making all of the above
survive a phone, a ultrawide monitor, and everything between.
