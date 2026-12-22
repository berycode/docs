---
layout: default
title: Position and stacking
parent: CSS
nav_order: 9
---

# Position and stacking

Normal flow is polite: each element waits its turn in the document. `position`
lets you interrupt — take an element out of the flow, pin it to a corner, float
it above everything. With that power comes the concept that confuses more
developers than any other: **stacking contexts.**

## 9.1 The five values

```css
position: static;     /* default — normal flow, ignores top/left/right/bottom */
position: relative;   /* stays in flow, offset from where it WOULD be */
position: absolute;   /* out of flow, positioned against a positioned ancestor */
position: fixed;      /* out of flow, positioned against the viewport */
position: sticky;     /* in flow, until it hits a threshold, then pins */
```

The offsets — `top`, `right`, `bottom`, `left` — only apply to the last four.

### `relative` — the nudge (and the anchor)

```css
.badge { position: relative; top: -6px; }   /* nudged up, layout otherwise unchanged */
```

Crucially, `position: relative` on a parent makes it the **containing block**
for absolutely-positioned descendants — half of all positioning is really just
"make this the anchor":

```css
.card { position: relative; }
.card .ribbon { position: absolute; top: 12px; right: -8px; }
```

### `absolute` — out of flow, anchored to the nearest positioned ancestor

An absolutely-positioned element is removed from normal flow — its siblings
close the gap as if it never existed. It positions against the nearest ancestor
with `position` other than `static` (or the initial containing block if none):

```css
.tooltip-wrap { position: relative; }
.tooltip {
  position: absolute;
  bottom: calc(100% + 8px);    /* just above the wrapper — no magic numbers */
  left: 50%;
  transform: translateX(-50%);
}
```

**The `bottom: calc(100% + 8px)` idiom** beats pixel values: `100%` of the
tooltip's height = its own height, so it always sits exactly above the wrapper
regardless of content length.

Percentages resolve against the *containing block*: `left: 10%` = 10% of the
anchor's width. `inset: 0` stretches the element to fill the anchor — useful for
overlays:

```css
.overlay { position: absolute; inset: 0; background: rgb(0 0 0 / 0.5); }
```

### `fixed` — pinned to the viewport

```css
.nav {
  position: fixed;
  top: 0;
  inset-inline: 0;      /* left + right, logical — flips in RTL */
  z-index: 10;
}
```

Fixed elements don't scroll and don't respond to ancestor transforms — and a
`transform` on *any ancestor* changes the containing block for fixed descendants
(the "why is my fixed header scrolling with the page?" mystery; see §9.4).
Full-screen modals and sticky headers are the classic uses.

### `sticky` — the best of both

```css
.toc {
  position: sticky;
  top: 12px;            /* sticks once it would scroll past this point */
}
```

Sticky elements *stay in the flow* — they take up space and push siblings —
until scrolling would take them past their threshold, then they pin. It needs a
scroll container and usually a `top`/`bottom` value; if nothing seems to happen,
the usual cause is an ancestor with `overflow: hidden`, which clips the sticky
behavior.

Classic uses: sticky table headers, sticky sidebars, the "reveal-on-scroll"
section headers, and a bottom action bar that appears after you scroll past the
hero.

## 9.2 The offset properties and `inset`

```css
.box { top: 10px; right: 20px; bottom: 10px; left: 20px; }
.box { inset: 10px 20px; }              /* logical shorthand — same order */
.box { inset-inline: 0; inset-block: 0; }/* axis-based, RTL-safe */
```

When *both* `left` and `right` are set on an absolutely-positioned element with
a `width`, `left` wins in LTR (the direction of the inline start). With no
`width`, the box stretches between them.

**RTL note:** `left`/`right` are physical; `inset-inline-start`/`-end` flip
automatically. In an app that might ship RTL ([chapter 12](12-cascade-deep-dive.md)
covers `dir`), prefer the logical forms for anything positioned.

## 9.3 `z-index` — and the stacking-context rules

`z-index` orders elements along the screen's depth axis. But **`z-index` only
compares within the same stacking context** — and this is the entire source of
`z-index` frustration:

> An element with `z-index: 9999` inside a plain `z-index: 1` parent loses to a
> `z-index: 2` sibling of that parent. The parent's context encapsulates its
> children's z-order.

**What creates a stacking context** (non-exhaustive but covers ~95% of cases):

- `position: relative/absolute/fixed/sticky` **with** `z-index` other than
  `auto`
- `opacity` < 1
- `transform`, `filter`, `perspective`, `backdrop-filter`, `will-change` (of
  those properties)
- `isolation: isolate` — the *explicit* context creator
- `contain: paint`, flex/grid items with `z-index` ≠ `auto`, `<dialog>` in the
  top layer, and more

A handy rule of thumb: **anything that creates a "layer" creates a context.**

```
Parent A (z-index: 1, creates context)
  └─ child (z-index: 9999)     ← highest inside A…

Parent B (z-index: 2, sibling of A)
  └─ child (z-index: 0)        ← still paints ABOVE everything in A
```

**Debugging recipe:** in devtools, the Computed panel lists `stacking-context`
on any element — and Chrome's **Layers** panel draws the actual paint order.
When a z-index "does nothing," inspect both elements and find which one sits in
which context.

**Conventions that keep you sane:**

1. **Don't use huge z-index numbers.** Keep a small scale:
   `--z-sticky: 10; --z-dropdown: 100; --z-modal: 1000; --z-toast: 1100;` —
   defined once in custom properties ([chapter 11](11-custom-properties.md)).
2. **Fix stacking problems with `isolation: isolate`**, not bigger numbers —
   contain a component's internal z-order without leaking upward.
3. **Lift with the cheapest tool.** For hover elevation, `transform: translateY`
   creates a context but costs little; avoid `filter`/`backdrop-filter` on huge
   scrolling areas (each creates a layer the compositor must manage).

## 9.4 The transform gotcha (fixed inside transformed ancestors)

```css
.modal-parent { transform: translateZ(0); }   /* "for performance" */
.modal-child {
  position: fixed;
  inset: 0;               /* ⚠ now anchored to .modal-parent, not the viewport */
}
```

Any ancestor with a `transform` (or `filter`, `perspective`, `will-change`)
becomes the containing block for `fixed` descendants — the modal now scrolls
with the page. This bites everyone once. Diagnosis: your fixed element moves
when it shouldn't; the ancestor has a transform (even an invisible one from a
library's "layer promotion").

The fixes, in order of preference: remove the transform, move the fixed element
out of that subtree, or use `position: absolute` + a `position: fixed`-shaped
ancestor if the geometry allows.

## 9.5 Practical recipes

**A modal (structure matters):**

```html
<div class="modal-root">          <!-- position: fixed; inset: 0; z-index: var(--z-modal) -->
  <div class="modal-scrim"></div> <!-- absolute inset 0, dark overlay -->
  <div class="modal-card" role="dialog" aria-modal="true">…</div>
</div>
```

Keeping scrim + card inside one fixed root means the whole thing shares one
stacking context — nothing on the page can accidentally paint over the card.

**The "corner ribbon":**

```css
.card { position: relative; overflow: hidden; }   /* overflow clips the diagonal */
.ribbon {
  position: absolute;
  top: 16px;
  right: -32px;
  transform: rotate(45deg);
  background: crimson;
  color: white;
  padding: 4px 40px;
}
```

**A sticky section header** inside a scrolling article:

```css
.article h2 {
  position: sticky;
  top: 0;
  background: white;          /* must have a background or text overlaps */
  padding-block: 0.5rem;
}
```

**Anchored dropdown (simplified):**

```css
.dropdown-wrap { position: relative; }
.dropdown {
  position: absolute;
  top: calc(100% + 6px);
  inset-inline-start: 0;
  z-index: var(--z-dropdown);
}
```

## 9.6 Try it

1. Build the four positions in one demo page: a relative nudge, an absolute
   ribbon, a fixed nav, and a sticky heading. Toggle each `position` value and
   watch flow change.
2. Reproduce the z-index betrayal: parent A (`z-index: 1`, child `9999`) vs
   parent B (`z-index: 2`, child `0`). Fix it with `isolation` and with a
   bigger number — understand why the number is the worse fix.
3. Find a transform-created containing block: put `transform: translateZ(0)` on
   a wrapper around a `position: fixed` bar and scroll. Remove it and compare.
4. Make the modal from §9.5 and verify with devtools' Computed panel that the
   root creates exactly one stacking context containing scrim and card.
5. Take a real page's header and convert it from `fixed` to `sticky`. Find out
   what `overflow: hidden` on an ancestor does to sticky (then remove it).

## What you know now

- All five `position` values — what leaves flow, what anchors where.
- Stacking contexts: who creates them, why your `9999` loses, and `isolation`.
- The transform/`fixed` containing-block trap.
- Recipes: modals, ribbons, sticky headers, dropdowns.

Next: [Motion](10-motion.md) — transitions and animations that move pixels on
the GPU instead of janking the main thread.
