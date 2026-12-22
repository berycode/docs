---
layout: default
title: Flexbox
parent: CSS
nav_order: 6
---

# Flexbox

Flexbox is CSS finally admitting: *sometimes you just want things in a row (or a
column), spaced nicely, centered, and wrapped when there's no room.* One
container property, a handful of item properties, and a decade of "how do I
center a div" questions disappear.

## 6.1 The model: two axes

A flex container has a **main axis** (where items flow) and a **cross axis**
(perpendicular). Everything is vocabulary for those two axes:

```css
.toolbar {
  display: flex;              /* block-level flex container */
  gap: 12px;                  /* space between items — the modern way */
}
```

```css
.toolbar { flex-direction: row; }   /* main axis = horizontal (default) */
.toolbar { flex-direction: column; }/* main axis = vertical */
.toolbar { flex-wrap: wrap; }       /* items wrap to new lines */
```

`display: flex` makes the container block-level. `display: inline-flex` makes it
shrink-wrap like an inline element — useful for a badge group inside a sentence.

```
  main axis ──────────────────────────────►
  cross axis                                │  ┌──────┐ ┌──────┐ ┌──────┐
  ▼                                         │  │  1   │ │  2   │ │  3   │
                                            │  └──────┘ └──────┘ └──────┘
```

## 6.2 Alignment — three properties, two axes

This is the heart of flexbox. On the **container**:

```css
.container {
  justify-content: center;    /* along MAIN axis */
  align-items: center;        /* along CROSS axis */
  gap: 16px;
}
```

`justify-content` values (main axis): `flex-start` (default), `center`,
`flex-end`, `space-between`, `space-around`, `space-evenly`.

```
flex-start        center          space-between       space-evenly
┌─┬─┬─┐           ┌───┬─┬─┬───┐   ┌─┬───┬─┬───┬─┐    ┌──┬─┬───┬─┬──┐
│1│2│3│           │ 1 │2│3│   │   │1│   │2│   │3│    │  │1│   │2│   │3│...
└─┴─┴─┘           └───┴─┴─┴───┘   └─┴───┴─┴───┴─┘    └──┴─┴───┴─┴──┘
```

`align-items` values (cross axis): `stretch` (default), `flex-start`, `center`,
`flex-end`, `baseline`.

Two longhand variants exist when you need *some* items aligned differently:

```css
.container { justify-content: center; }
.item-end { margin-inline-start: auto; }  /* push THIS item to the far end */
```

`margin-inline-start: auto` (or `margin-block: auto` on a column) is the classic
"push apart" trick — auto margins eat free space on both sides equally, which
also *centers* that item. Knowing both gives you every arrangement:

```css
.nav { display: flex; gap: 16px; }
.nav .spacer { margin-inline-start: auto; }   /* logo left, links right */
```

## 6.3 The item properties: `flex`

Each item can be told how to grow, shrink, and what its base size is — the
`flex` shorthand, whose three values are `grow shrink basis`:

```css
.item { flex: 0 1 auto; }     /* default: don't grow, shrink if needed, natural size */
.item { flex: 1; }            /* flex: 1 1 0% — grow to share space equally */
.item { flex: 2; }            /* take twice the growth share of a flex: 1 sibling */
.item { flex: 0 0 200px; }    /* fixed 200px: never grow, never shrink */
.item { flex: 1 1 300px; }    /* ideal 300px, but grow/shrink to fit */
```

**The `basis` is the starting guess; growth and shrinking happen from there.**
A sidebar + content layout in three lines:

```css
.layout { display: flex; gap: 24px; }
.sidebar { flex: 0 0 280px; }   /* always 280px */
.main { flex: 1 1 0; }          /* takes everything else */
```

Wrapping + growing is where flexbox shines for card grids:

```css
.cards {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.card {
  flex: 1 1 260px;   /* at least ~260px, grow to fill leftover space */
}
```

One row with three cards? They share it evenly. Squeeze to phone width? They
wrap to multiple rows, each row filling itself. **No media queries.** (Grid does
this too, with better row control — [chapter 7](07-grid.md).)

### The `min-width: auto` trap

Flex items default to `min-width: auto`, which means *"I refuse to shrink below
my content's intrinsic width."* A long word, a `<pre>` block, or an image with a
fixed intrinsic size will therefore **refuse to shrink and blow out your
layout** — the single most common flexbox bug:

```css
.item {
  min-width: 0;      /* the fix — allow it to shrink below content size */
  overflow-wrap: anywhere;  /* and let long text break */
}
```

Reach for `min-width: 0` reflexively any time a flex/grid child holds text that
overflows. (Flex items also have `min-height: 0` for the vertical version.)

## 6.4 Centering — the four incantations

"How do I center a div" was CSS's longest-running joke. Flexbox ended it:

```css
/* 1. Center in both axes (the one you want) */
.parent { display: flex; justify-content: center; align-items: center; }

/* 2. Center with grid (even shorter) */
.parent { display: grid; place-items: center; }

/* 3. Center a fixed-size box with auto margins (works in flex too) */
.child { margin: auto; }

/* 4. The old absolute-positioning dance — still valid when you must */
.parent { position: relative; }
.child { position: absolute; inset: 0; margin: auto; }
```

For a *full-viewport* centered splash:

```css
.splash {
  min-height: 100dvh;              /* dvh: dynamic viewport height, mobile-safe */
  display: grid;
  place-items: center;
}
```

(`dvh` over `vh` matters on mobile — see [chapter 8](08-responsive-design.md).)

## 6.5 Real patterns

**Sticky footer** — content grows, footer stays at the bottom:

```css
.page {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}
.page > main { flex: 1; }          /* pushes footer down */
```

**Nav with a pushed-right action:**

```css
.nav { display: flex; align-items: center; gap: 16px; }
.nav .actions { margin-inline-start: auto; }
```

**Toolbar that wraps gracefully:**

```css
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
```

**Vertical centering of an icon beside text** (baseline, not center — often
better optically):

```css
.icon-row { display: flex; align-items: baseline; gap: 8px; }
```

## 6.6 Order and `gap`

- **`gap` replaced margins for spacing.** It only puts space *between* items —
  never before the first or after the last, no collapse weirdness. If you're
  still doing `.item + .item { margin-left: 8px }`, switch to `gap`.
- **`order`** reorders items visually (`order: -1` pulls an item to the front).
  It changes *visual* order only — keyboard/tab order follows the DOM, so
  reordering with `order` can create an accessibility mismatch. Use it for
  trivial visual tweaks, not for restructuring navigation.
- **`flex-basis: 0` vs `auto`** is the subtle one: `flex: 1 1 0` distributes
  *all* space equally regardless of content; `flex: 1 1 auto` distributes only
  the *leftover* space (content keeps its natural size first). For equal-width
  columns, `0` is usually what you mean.

## 6.7 Try it

1. Center a `<div>` inside a `<div>` four ways (the list above). Use each one
   on a real element later — you'll reach for `place-items: center` most.
2. Build a card row with `flex: 1 1 260px` and resize the window. Watch cards
   wrap and each row fill evenly. Then add `flex-wrap: nowrap` and watch the
   overflow.
3. Reproduce the `min-width: auto` bug: a flex child containing a 300-character
   unbroken string, inside a 400px container. Fix it with `min-width: 0`.
4. Make the sticky-footer page with `min-height: 100dvh` and a `main { flex: 1 }`.
   Test with short content (footer at bottom) and long content (footer after
   content).
5. Build a navbar: logo, links, and a button pushed right with
   `margin-inline-start: auto`. Shrink to 360px and add `flex-wrap` so it
   survives.

## What you know now

- Main vs cross axis, and how `justify-content` (main) and `align-items` (cross)
  split the job.
- `flex: grow shrink basis` — and why `min-width: 0` is the bug fix you'll
  type a hundred times.
- Every centering method, including the one-liner you'll actually use.
- `gap` over margins, sticky footers, and the `order`/accessibility caveat.

Next: [Grid](07-grid.md) — two-dimensional layout, when flexbox's one axis
isn't enough.
