---
layout: default
title: Flexbox
parent: CSS
nav_order: 6
---

# Flexbox

Flexbox is CSS finally admitting something developers wanted all along:
*sometimes you just want things in a row (or a column), spaced nicely,
centered, and wrapped when there's no room.* In this chapter we build the
mental model everything else hangs on — two axes and the vocabulary for them —
then work through alignment, the `flex` shorthand down to its three numbers,
and the four ways to center a div that used to be an interview question.

We'll finish with real page patterns (sticky footers, navbars, card grids that
wrap without media queries), the `min-width: auto` trap that causes more
flexbox bug reports than everything else combined, and the accessibility
caveat around `order` that most tutorials skip. By the end you'll be able to
predict what a flex rule does before you render it.

## 6.1 The model: two axes

A flex container has a **main axis** (where items flow) and a **cross axis**
(perpendicular to it). Every property in flexbox is vocabulary for those two
axes — once that lands, the spec stops feeling like a list of options and
starts feeling like a small, consistent language:

```css
.toolbar {
  display: flex;              /* block-level flex container */
  gap: 12px;                  /* space between items — the modern way */
}
```

```css
.toolbar { flex-direction: row; }    /* main axis = horizontal (default) */
.toolbar { flex-direction: column; } /* main axis = vertical */
.toolbar { flex-wrap: wrap; }        /* items wrap to new lines */
```

`flex-direction` decides which axis is the *main* one. `flex-wrap: wrap` lets
items break onto additional lines along that main axis; without it (the
default `nowrap`) items shrink or overflow instead.

```
  flex-direction: row (default)          flex-direction: column

  main axis ──────────────────────►      main axis
  cross axis ▼                           │  ┌──────┐
                                         │  │  1   │
  ┌──────┐ ┌──────┐ ┌──────┐             │  ├──────┤
  │  1   │ │  2   │ │  3   │             │  │  2   │
  └──────┘ └──────┘ └──────┘             │  ├──────┤
                                         │  │  3   │
  cross axis points down (▼)             ▼  └──────┘
                                         cross axis points right (►)
```

`display: flex` makes the container block-level — it takes the full width of
its parent. `display: inline-flex` makes it shrink-wrap like an inline
element — useful for a badge group inside a sentence:

```html
<p>
  Status:
  <span style="display: inline-flex; gap: 6px;">
    <span class="badge">beta</span><span class="badge">v2</span>
  </span>
</p>
<!-- Output: the badge pair hugs its content instead of stretching
     across the paragraph -->
```

One container property (`display`), two axis properties (`flex-direction`,
`flex-wrap`), and everything else is either alignment on those axes or sizing
of the items. That's the whole surface area.

## 6.2 Alignment — three properties, two axes

This is the heart of flexbox. On the **container**:

```css
.container {
  justify-content: center;    /* along MAIN axis */
  align-items: center;        /* along CROSS axis */
  gap: 16px;
}
/* Output: all items centered as a group, side to side, and vertically
   centered within the container's height */
```

`justify-content` values (main axis):

| Value | Arrangement |
|---|---|
| `flex-start` (default) | items packed to the start, free space at the end |
| `flex-end` | items packed to the end |
| `center` | group centered, equal space on both sides |
| `space-between` | first at start, last at end, equal gaps between |
| `space-around` | equal space around each item (half-gaps at the edges) |
| `space-evenly` | equal space everywhere, including the edges |

```
  flex-start        center          space-between       space-evenly
  ┌─┬─┬─┐           ┌───┬─┬─┬───┐   ┌─┬───┬─┬───┬─┐    ┌──┬─┬───┬─┬──┐
  │1│2│3│           │ 1 │2│3│   │   │1│   │2│   │3│    │  │1│   │2│   │3│...
  └─┴─┴─┘           └───┴─┴─┴───┘   └─┴───┴─┴───┴─┘    └──┴─┴───┴─┴──┘
  packed left       group centered  edges pinned,        equal everywhere
                                        even gaps        (half-gaps at edges)
```

`align-items` values (cross axis): `stretch` (default), `flex-start`,
`center`, `flex-end`, `baseline`.

| Value | Cross-axis behavior |
|---|---|
| `stretch` | items stretch to fill the container's cross size (default) |
| `flex-start` / `flex-end` | items align to that edge of the line |
| `center` | items centered in the cross axis |
| `baseline` | items aligned by their *text baselines*, not their boxes |

The third property is the item-level escape hatch:

```css
.container { align-items: stretch; }
.item-center { align-self: center; }   /* THIS one item opts out */
/* Output: all items stretch full height except .item-center, which sits
   centered on the cross axis */
```

`align-self` (and `justify-self` in modern browsers for the main axis) lets
one item deviate from the container's rule — you need it often enough that
it's worth knowing it exists.

**Auto margins: the classic "push apart" trick.** When some items should
align one way and one item should move, reach for auto margins instead of a
second alignment mode:

```css
.nav { display: flex; gap: 16px; }
.nav .spacer { margin-inline-start: auto; }   /* logo left, links right */
/* Output: [logo] ................ [links][actions]
   the auto margin eats every pixel of free space before .spacer */
```

`margin-inline-start: auto` (or `margin-block: auto` on a column) is the
classic push-apart: auto margins eat free space on *both* sides equally, which
also means a lone child with `margin: auto` gets **centered** on that axis.
Knowing both approaches gives you every arrangement:

```css
.nav { display: flex; align-items: center; gap: 16px; }
.nav .actions { margin-inline-start: auto; }   /* pushes actions right,
                                                  centers them vertically too */
```

`align-items: baseline` deserves a mention while we're here: it lines up items
by where their *text* sits, not by their boxes. A big number next to a small
label looks wrong with `center` and right with `baseline`, because the eye
reads the baseline as the shared line.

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

The three numbers, in order:

| Number | Property | Job |
|---|---|---|
| 1st | `flex-grow` | how greedily this item takes *free* space (0 = not at all) |
| 2nd | `flex-shrink` | how hard it fights *overflow* when space is tight (0 = refuses) |
| 3rd | `flex-basis` | the starting size before growing/shrinking is applied |

**The `basis` is the starting guess; growth and shrinking happen from there.**
A sidebar + content layout in three lines:

```css
.layout { display: flex; gap: 24px; }
.sidebar { flex: 0 0 280px; }   /* always 280px */
.main { flex: 1 1 0; }          /* takes everything else */
/* Output: 280px sidebar pinned left, main column absorbs every remaining
   pixel at any viewport width */
```

**`flex-basis: 0` vs `auto` is the subtle one.** They change where sizing
starts, and therefore what "equal" means:

```
  three items in a 600px row (no gap):

  flex: 1 1 0        →   ┌───┬───┬───┐   everyone starts at 0, so all
                          └───┴───┴───┘   600px is shared equally → 200 each

  flex: 1 1 auto     →   ┌─┬─────┬───┐   each keeps its content size first,
                          └─┴─────┴───┘   only the *leftover* is shared
```

`flex: 1 1 0` distributes *all* space equally regardless of content;
`flex: 1 1 auto` distributes only the *leftover* space (content keeps its
natural size first). For equal-width columns, `0` is usually what you mean.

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
/* Output: 3 cards on a wide row share it evenly; shrink to phone width and
   they wrap to 2-up, then 1-up — each row still fills itself */
```

One row with three cards? They share it evenly. Squeeze to phone width? They
wrap to multiple rows, each row filling itself. **No media queries.** (Grid
does this too, with better row control — [chapter 7](07-grid.md).)

### The `min-width: auto` trap

Flex items default to `min-width: auto`, which means *"I refuse to shrink
below my content's intrinsic width."* A long word, a `<pre>` block, or an
image with a fixed intrinsic size will therefore **refuse to shrink and blow
out your layout** — the single most common flexbox bug:

```css
.item {
  min-width: 0;            /* the fix — allow it to shrink below content size */
  overflow-wrap: anywhere; /* and let long text break */
}
/* Output: the 300-character unbroken string now wraps inside its column
   instead of pushing the container past 100% width */
```

Reach for `min-width: 0` reflexively any time a flex/grid child holds text
that overflows. The vertical version exists too: flex items default to
`min-height: auto`, so a column child with tall content can refuse to shrink —
`min-height: 0` is the same fix on the other axis.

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

```
  1. flex, both axes             2. grid, one line
  ┌────────────────────┐         ┌────────────────────┐
  │         ┌───┐      │         │         ┌───┐      │
  │         │ ● │      │         │         │ ● │      │
  │         └───┘      │         │         └───┘      │
  └────────────────────┘         └────────────────────┘
  justify-content: center        place-items: center
  align-items: center

  3. auto margins                4. absolute + inset: 0
  ┌────────────────────┐         ┌────────────────────┐
  │      ┌───┐         │         │         ┌───┐      │
  │      │ ● │         │         │         │ ● │      │
  │      └───┘         │         │         └───┘      │
  └────────────────────┘         └────────────────────┘
  .child { margin: auto }        position: absolute; inset: 0; margin: auto
```

Method 1 is what you'll type nine times out of ten. Method 2 is one line and
also works in a container that isn't flex. Method 3 needs a *fixed-size*
child (auto margins absorb free space, and a full-width block has none to
absorb horizontally). Method 4 is for overlays — an absolutely positioned
child can't participate in flex layout, so you fake the centering with
`inset: 0` plus `margin: auto`.

For a *full-viewport* centered splash:

```css
.splash {
  min-height: 100dvh;              /* dvh: dynamic viewport height, mobile-safe */
  display: grid;
  place-items: center;
}
/* Output: the hero block sits dead center of the screen on desktop and
   mobile, even when the mobile browser chrome slides in and out */
```

(`dvh` over `vh` matters on mobile — see [chapter 8](08-responsive-design.md).
Using `vh` there means the hero jumps when the URL bar hides.)

## 6.5 Real patterns

**Sticky footer** — content grows, footer stays at the bottom:

```css
.page {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}
.page > main { flex: 1; }          /* pushes footer down */
/* Output: short page → footer sits at the bottom of the viewport;
   long page → footer sits after the content, page scrolls normally */
```

**Nav with a pushed-right action:**

```css
.nav { display: flex; align-items: center; gap: 16px; }
.nav .actions { margin-inline-start: auto; }
/* Output: [logo] [links] .................... [Sign in] */
```

**Toolbar that wraps gracefully:**

```css
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
/* Output: buttons flow in a row on desktop and wrap to a second row on a
   phone without overlapping or leaving holes */
```

**Vertical centering of an icon beside text** (baseline, not center — often
better optically):

```css
.icon-row { display: flex; align-items: baseline; gap: 8px; }
/* Output: the icon sits on the same visual line as the text it labels,
   instead of floating at the box center */
```

**Media object** — avatar beside text, the pattern behind comments and list
rows:

```css
.comment { display: flex; gap: 12px; align-items: flex-start; }
.comment img { flex: 0 0 40px; }   /* avatar never shrinks */
.comment .body { flex: 1 1 0; min-width: 0; }  /* text column shrinks + wraps */
/* Output: 40px avatar pinned left; the text column takes the rest and wraps
   long URLs instead of stretching the row */
```

**Dialog footer with two action clusters:**

```css
.dialog-footer {
  display: flex;
  justify-content: space-between;   /* [Cancel] ......... [Save] */
  gap: 12px;
}
/* Output: secondary action hugs the left edge, primary hugs the right,
   with even space between the two clusters */
```

## 6.6 Order and `gap`

**`gap` replaced margins for spacing.** It only puts space *between* items —
never before the first or after the last, and there's no margin-collapsing
weirdness to reason about. If you're still doing `.item + .item { margin-left:
8px }`, switch to `gap`: it's one property on the container, it survives
`flex-wrap` (every row gets the gap), and the first and last items stay flush
with the edges:

```css
.list { display: flex; gap: 8px; flex-wrap: wrap; }
/* Output: 8px between every pair of items, including across wrapped rows,
   and zero margin outside the ends */
```

**`order`** reorders items visually (`order: -1` pulls an item to the front).
It changes *visual* order only — keyboard/tab order follows the DOM, so
reordering with `order` can create an accessibility mismatch: a sighted user
sees "Edit" first, a keyboard user tabs to it last. Use it for trivial visual
tweaks (moving a badge, reordering a toolbar on small screens), not for
restructuring navigation.

```css
.card .badge { order: -1; }   /* badge renders above the title, DOM unchanged */
/* Output: badge visually first; DOM order — and tab order — untouched */
```

## Where this shows up in real projects

1. **Navbars** — logo left, links right: one `margin-inline-start: auto` on
   the actions cluster. Every site you've ever used has this.
2. **Sticky footer shells** — `min-height: 100dvh` column with `main {
   flex: 1 }`, so short pages don't strand the footer mid-screen.
3. **Card grids** — `flex: 1 1 260px` plus `flex-wrap: wrap` gives a
   responsive grid with no media queries (switch to [chapter 7](07-grid.md)
   when you need rows *and* columns controlled).
4. **Comment threads and list rows** — the media-object pattern: fixed
   avatar (`flex: 0 0 40px`) beside a `min-width: 0` text column.
5. **Toolbars and formatting bars** — `flex-wrap` + `gap` + `align-items:
   center`, so buttons reflow instead of overflowing on a phone.
6. **Button groups and segmented controls** — equal-width segments via
   `flex: 1 1 0`, spacing via `gap` instead of sibling margins.
7. **Dialog footers** — `justify-content: space-between` to pin Cancel left
   and Save right, whatever their label widths are.
8. **Dashboard stat rows** — four metrics that share a row evenly on desktop
   and wrap 2×2 on mobile, from the same three lines.
9. **Admin sidebar + content** — `flex: 0 0 280px` beside `flex: 1 1 0`,
   which is the whole layout.
10. **Mobile bottom tab bars** — `justify-content: space-around` (or
    `space-evenly`) so five icons distribute across the width.
11. **Pricing and settings rows** — label left, value right: `space-between`
    on a two-child row gives you the dotted-leader look for free.

## Common mistakes

| Symptom | Why | Fix |
|---|---|---|
| Container overflows horizontally; a child won't shrink | `min-width: auto` — the item refuses to go below its content's intrinsic width | `min-width: 0` (and `overflow-wrap: anywhere` for text) |
| "Equal" columns come out different widths | `flex: 1 1 auto` keeps each item's content size as the basis; only leftover space is shared | `flex: 1 1 0` so everyone starts at zero |
| `justify-content: center` centers horizontally but not vertically | Wrong axis — justify runs along the *main* axis | Add `align-items: center` (or use grid's `place-items`) |
| Percentage-width items plus `gap` overflow the container | `gap` adds space *between* items on top of their widths | Let items grow instead: `flex: 1 1 0` with `gap` |
| Tab order doesn't match what's on screen | `order` changed the visual order; the DOM (and focus order) didn't move | Keep DOM order sane; use `order` only for trivial visual tweaks |
| Text is crushed, images squashed to slivers | Default `flex-shrink: 1` with a content-sized basis | `flex: 0 0 auto` for fixed things, `min-width: 0` for text columns |
| First and last items sit half-inset from the edges | `space-around` gives each item equal space *around* it, including half-gaps at the ends | `space-between` when the ends should be flush |
| Icon looks slightly low (or high) beside its label | `center` aligns boxes; the eye reads the *baseline* | `align-items: baseline` |
| Footer sits below the fold on short pages | Fixed height, or `main` has no reason to grow | `min-height: 100dvh` on the column + `main { flex: 1 }` |
| Column container collapses to the height of its content | Nothing tells it to fill the viewport | Give the container `min-height: 100dvh` (or a definite height) |
| Fighting to lay out a grid of rows *and* columns with flex | Flex is one-dimensional by design | Two-dimensional layout is [chapter 7](07-grid.md) |

## Practice

1. Center a `<div>` inside a `<div>` four ways (the list in 6.4). Use each
   one on a real element later — you'll reach for `place-items: center`
   most.
2. Build a card row with `flex: 1 1 260px` and resize the window. Watch cards
   wrap and each row fill evenly. Then add `flex-wrap: nowrap` and watch the
   overflow you've been avoiding.
3. Reproduce the `min-width: auto` bug: a flex child containing a
   300-character unbroken string, inside a 400px container. Confirm the
   overflow, then fix it with `min-width: 0` and confirm the wrap.
4. Make the sticky-footer page with `min-height: 100dvh` and a `main {
   flex: 1 }`. Test with short content (footer at bottom) and long content
   (footer after content).
5. Build a navbar: logo, links, and a button pushed right with
   `margin-inline-start: auto`. Shrink to 360px and add `flex-wrap` so it
   survives.
6. Put three unequal items in a row — a short word, a long sentence, an
   image — and try `align-items: center` vs `baseline`. Judge which reads as
   "aligned" with your own eyes; then check `stretch` for contrast.
7. Take one child in a flex container and give it `margin: auto`. Watch it
   center on both axes. Then split that into `margin-inline: auto` and
   `margin-block: auto` to see which axis each one owns.
8. In a row of three items, predict the pixel layout for `space-between`,
   `space-around`, and `space-evenly` by drawing it first. Then set them and
   check your drawing.

## Questions

1. What are the two axes of a flex container, and which property controls
   alignment on each?
2. What does `flex: 1` expand to, and what do its three numbers mean?
3. Why does a 300-character unbroken string blow out a flex layout, and
   what's the fix?
4. What is the difference between `flex: 1 1 0` and `flex: 1 1 auto`, and
   which one gives you equal-width columns?
5. Name four ways to center a child in both axes, and when you'd use the
   absolute-positioning one.
6. What does `margin-inline-start: auto` do on a flex item? Give one real
   use for it.
7. Why can `order` create an accessibility problem?

## Answers

1. **Main axis (where items flow) and cross axis (perpendicular to it).**
   `flex-direction` picks which one is the main axis; `justify-content`
   aligns along the main axis, `align-items` (and `align-self`) along the
   cross axis:

   ```css
   .container {
     flex-direction: row;        /* main = horizontal */
     justify-content: center;    /* centers left/right */
     align-items: center;        /* centers top/bottom */
   }
   ```

2. **`flex: 1` expands to `flex: 1 1 0%` — grow 1, shrink 1, basis 0%.**
   The item participates fully in growing (sharing free space) and shrinking
   (fighting overflow), and starts from zero so all free space is shared
   equally:

   ```css
   .a { flex: 1; }   /* 50% each with a sibling */
   .b { flex: 1; }
   .c { flex: 2; }   /* this one takes twice the growth share */
   ```

3. **Because of `min-width: auto`.** Flex items won't shrink below their
   content's intrinsic width by default, so the unbroken string forces the
   item wider than its share and the row overflows. The fix:

   ```css
   .item {
     min-width: 0;
     overflow-wrap: anywhere;
   }
   ```

4. **`0` means everyone starts at zero and shares *all* space equally;
   `auto` means each item keeps its content size and shares only what's
   left.** For equal columns, `0` is what you mean:

   ```css
   .col { flex: 1 1 0; }      /* equal, whatever the content */
   .col { flex: 1 1 auto; }   /* content-sized, leftover shared */
   ```

   ```
   600px row, three items:
   basis 0    →  200 / 200 / 200   (equal)
   basis auto →  120 / 300 / 180   (content first, then leftovers)
   ```

5. **(1)** `display: flex; justify-content: center; align-items: center;`
   **(2)** `display: grid; place-items: center;` **(3)** `margin: auto` on a
   fixed-size child **(4)** `position: absolute; inset: 0; margin: auto;` on
   a `position: relative` parent. The absolute version is for overlays and
   fixed-position elements that can't participate in flex layout:

   ```css
   .overlay {
     position: fixed;
     inset: 0;
     display: grid;
     place-items: center;   /* or: children absolute with inset: 0; margin: auto */
   }
   ```

6. **It gives the item an auto inline-start margin, which absorbs every bit
   of free space before it** — pushing the item (and everything after it) to
   the far end. The classic use is a navbar:

   ```css
   .nav { display: flex; gap: 16px; }
   .nav .actions { margin-inline-start: auto; }
   /* Output: [logo][links] .................... [actions] */
   ```

7. **`order` changes only the visual order; focus and tab order still follow
   the DOM.** A keyboard user can end up tabbing in a different sequence than
   the one the eye sees, which disorients anyone navigating by keyboard or
   screen reader. Keep the DOM order correct, use `order` for small visual
   nudges only.

## What you know now

- Main vs cross axis, and how `justify-content` (main) and `align-items`
  (cross) split the job — plus `align-self` for the one item that opts out.
- `flex: grow shrink basis` — why `basis: 0` beats `basis: auto` for equal
  columns, and why `min-width: 0` is the bug fix you'll type a hundred times.
- Every centering method, including the one-liner you'll actually use, and
  the auto-margin trick behind `margin-inline-start: auto`.
- `gap` over margins, sticky footers, the media-object pattern, and the
  `order`/accessibility caveat.

Next: [Grid](07-grid.md) — two-dimensional layout, when flexbox's one axis
isn't enough.
