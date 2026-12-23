---
layout: default
title: Position and stacking
parent: CSS
nav_order: 9
---

# Position and stacking

Normal flow is polite: each element waits its turn in the document. `position`
lets you interrupt — take an element out of the flow, pin it to a corner, float
it above everything. In this chapter we work through all five values, what each
one anchors to, and the offset properties that drive them (including the
logical, RTL-safe forms). Then we get to the concept that confuses more
developers than any other: **stacking contexts.**

Positioning is where several separate CSS features quietly intersect: a
transform becomes a containing block, `opacity` below 1 becomes a stacking
context, an `overflow` declaration can kill a sticky element. Those
intersections are where the bugs live, so we name each trap as we meet it and
finish with recipes you can paste into a real page.

## 9.1 The five values

```css
position: static;     /* default — normal flow, ignores top/left/right/bottom */
position: relative;   /* stays in flow, offset from where it WOULD be */
position: absolute;   /* out of flow, positioned against a positioned ancestor */
position: fixed;      /* out of flow, positioned against the viewport */
position: sticky;     /* in flow, until it hits a threshold, then pins */
```

Two questions separate them: does it stay in flow, and what is it positioned
against?

| Value | In flow? | Anchored to | You'll use it for |
| --- | --- | --- | --- |
| `static` | Yes (default) | — offsets are ignored | Normal document flow |
| `relative` | Yes | — offset from where it would have been | Small nudges; anchoring absolute children |
| `absolute` | No | Nearest positioned ancestor | Ribbons, tooltips, overlays |
| `fixed` | No | The viewport | App headers, back-to-top, modals |
| `sticky` | Yes, until pinned | Nearest scrollport + a threshold | Sticky headers, table heads, TOC |

The offsets — `top`, `right`, `bottom`, `left` — only apply to the last four;
on a `static` element they do nothing, which is the first "my CSS is ignored"
moment most people hit.

### `relative` — the nudge (and the anchor)

```css
.badge { position: relative; top: -6px; }   /* nudged up, layout otherwise unchanged */
```

A relative element is offset from the position it *would* have had, and
nothing else moves. Its original space in flow is preserved, which is why a
nudge can make a badge overlap its neighbour — the space is still there, the
painting moved.

Crucially, `position: relative` on a parent makes it the **containing block**
for absolutely-positioned descendants — half of all positioning is really just
"make this the anchor":

```css
.card { position: relative; }
.card .ribbon { position: absolute; top: 12px; right: -8px; }
```

The browser walks up the ancestor tree looking for the first ancestor whose
`position` is not `static`. Static ancestors are skipped entirely:

```
<html>                      ← initial containing block (the fallback anchor)
  <body>
    <section>   position: static   ← skipped, keep walking up
      <article> position: relative ← nearest positioned ancestor: THIS is the anchor
        <div class="ribbon" style="position: absolute">
           top: 12px; right: -8px
           ↑ resolves against <article>'s padding box
        </div>
      </article>
    </section>
  </body>
</html>
```

Two details in that diagram matter. The containing block for an
absolutely-positioned element is the anchor's *padding box*, not its border
box — `inset: 0` on a child stops at the inside of the border. And with no
positioned ancestor the anchor falls back to the initial containing block,
viewport-sized at the document root. Without a positioned parent, an
"absolute" element lands at the top-left of the *page*, not the box you were
staring at.

### `absolute` — out of flow, anchored to the nearest positioned ancestor

An absolutely-positioned element is out of flow — siblings close the gap as if
it never existed. It positions against the nearest ancestor with `position`
other than `static` (or the initial containing block if none):

```css
.tooltip-wrap { position: relative; }
.tooltip {
  position: absolute;
  bottom: calc(100% + 8px);    /* just above the wrapper — no magic numbers */
  left: 50%;
  transform: translateX(-50%);
}
```

**The `bottom: calc(100% + 8px)` idiom** beats pixel values: `100%` = the
tooltip's own height, so it always sits exactly above the wrapper regardless
of content length. The same shape works on other edges — `top: calc(100% + 8px)`
drops a dropdown below its trigger.

Percentages resolve against the *containing block*: `left: 10%` = 10% of the
anchor's width. `inset: 0` stretches the element to fill the anchor — useful
for overlays:

```css
.overlay { position: absolute; inset: 0; background: rgb(0 0 0 / 0.5); }
```

The overlay fills its anchor and moves only when the anchor moves, so a
skeleton loader in there never drifts.

### `fixed` — pinned to the viewport

```css
.nav {
  position: fixed;
  top: 0;
  inset-inline: 0;      /* left + right, logical — flips in RTL */
  z-index: 10;
}
```

Fixed elements don't scroll and don't take part in flow: content slides
underneath as if they were not there — right for a header, wrong if you
expected it to push the hero down. With no transformed ancestor the containing
block is the viewport itself, so `top: 0; inset-inline: 0` pins a full-width
bar to the top edge. They also don't respond to ancestor transforms: a
`transform` on *any ancestor* changes the containing block for fixed
descendants (the "why is my fixed header scrolling with the page?" mystery;
see §9.4). Full-screen modals and sticky headers are the classic uses.

### `sticky` — the best of both

```css
.toc {
  position: sticky;
  top: 12px;            /* sticks once it would scroll past this point */
}
```

Sticky elements *stay in the flow* — they take up space and push siblings —
until scrolling would take them past their threshold, then they pin. Three
rules decide whether it works:

1. **It needs a threshold.** Without a `top`, `bottom`, `left`, or `right`
   value a sticky element never sticks; it behaves like `relative`.
2. **It needs a scroll container.** The nearest ancestor with `overflow`
   other than `visible` becomes the scrollport the threshold is measured
   against. If that ancestor never scrolls — `overflow: hidden` on a wrapper,
   for example — nothing ever happens. This is the usual cause of a sticky
   element that "doesn't work".
3. **It can't leave its parent.** Sticky pins only within its containing
   block, so it travels with its parent out of the viewport: a heading stops
   at the end of its section, which is useful, and surprising if you expected
   it to stick forever.

Classic uses: sticky table headers, sticky sidebars, "reveal-on-scroll"
section headers, and a bottom action bar that appears after you scroll past
the hero. One more detail: when it pins it floats over whatever scrolls
beneath, so it needs a `background` or you will read two layers of text at
once.

## 9.2 The offset properties and `inset`

```css
.box { top: 10px; right: 20px; bottom: 10px; left: 20px; }
.box { inset: 10px 20px; }              /* logical shorthand — same order */
.box { inset-inline: 0; inset-block: 0; }/* axis-based, RTL-safe */
```

`inset` is shorthand in the same clockwise order as `margin` —
`top right bottom left`. The physical properties and the logical properties
(`inset-block`, `inset-inline`) are two vocabularies for the same four edges:
the block axis runs top-to-bottom in horizontal writing modes, the inline axis
is the direction text runs.

When *both* `left` and `right` are set on an absolutely-positioned element with
a `width`, `left` wins in LTR (the direction of the inline start). With no
`width`, the box stretches between them. Over-constrained is not an error —
the browser silently picks a winner, which is why a tooltip can appear on the
wrong side without any warning in devtools:

```css
.tip { position: absolute; left: 0; right: 0; width: 240px; }
/* Output: width 240px wins, left: 0 anchors it, right: 0 is ignored (LTR) */

.tip { position: absolute; left: 0; right: 0; }
/* Output: no width — the box stretches to fill the containing block */
```

**RTL note:** `left`/`right` are physical; `inset-inline-start`/`-end` flip
automatically. In an app that might ship RTL ([chapter 12](12-cascade-deep-dive.md)
covers `dir`), prefer the logical forms for anything positioned.

## 9.3 `z-index` — and the stacking-context rules

1. **`z-index` orders elements along the screen's depth axis.** Higher paints
   over lower, on the z axis, within one coordinate system. But **`z-index`
   only compares within the same stacking context** — and this is the entire
   source of `z-index` frustration:

   > An element with `z-index: 9999` inside a plain `z-index: 1` parent loses
   > to a `z-index: 2` sibling of that parent. The parent's context encapsulates
   > its children's z-order.

   The browser never compares 9999 with 2. It compares the *contexts* first,
   then orders the children inside whichever context won:

   ```
   Parent A (z-index: 1, creates context)
     └─ child (z-index: 9999)     ← highest inside A…

   Parent B (z-index: 2, sibling of A)
     └─ child (z-index: 0)        ← still paints ABOVE everything in A

   paint order:  A as one unit (its children ordered inside it)
                 B as one unit (its children ordered inside it)  ← on top
   ```

2. **What creates a stacking context.** This is the non-exhaustive list that
   covers about 95% of real cases:

   | Trigger | Notes |
   | --- | --- |
   | Positioned element with `z-index` other than `auto` | `relative`, `absolute`, `fixed`, `sticky` + a number |
   | `opacity` less than 1 | Even `0.99` counts |
   | `transform`, `perspective`, `filter`, `backdrop-filter` | Any value other than `none` |
   | `translate`, `rotate`, `scale` (the individual properties) | Same rule as `transform` |
   | `will-change` naming any of the above | The hint creates the context immediately |
   | `isolation: isolate` | The *explicit* context creator, with no other side effects |
   | `contain: paint` | Also clips overflow, which is often the point |
   | Flex or grid item with `z-index` ≠ `auto` | Works even though the item is not positioned |
   | `<dialog>` in the top layer, open popovers | The top layer is its own stacking world |
   | `mix-blend-mode` other than `normal` | Blending needs an isolated group |

   A handy rule of thumb: **anything that creates a "layer" creates a
   context.** When a z-index "does nothing", work down that table and ask
   which context each element is really in.

3. **Inside one context, paint order is fixed.** Not a contest — a sequence:

   ```
   paint order inside ONE stacking context
   ──────────────────────────────────────
    1. the context root's own background and borders
    2. children with negative z-index
    3. in-flow, non-positioned block boxes
    4. floated boxes
    5. inline content (text, inline-level boxes)
    6. positioned children with z-index: auto or 0
    7. children with positive z-index              ← top
   ```

   This is why a `z-index: -1` child can end up *behind* its own parent's
   background: if the parent created no context, the child escapes into the
   ancestor's ordering.

4. **Debugging recipe:** devtools' Computed panel lists `stacking-context`
   on any element, and Chrome's **Layers** panel draws the actual paint order.
   When a z-index "does nothing", inspect both elements and find which context
   each one sits in. Ten seconds of inspection beats ten minutes of guessing
   at numbers.

5. **Conventions that keep you sane:**

   1. **Don't use huge z-index numbers.** Keep a small scale:
      `--z-sticky: 10; --z-dropdown: 100; --z-modal: 1000; --z-toast: 1100;` —
      defined once in custom properties ([chapter 11](11-custom-properties.md)).
      A number you can read tells you the layer; `9999` tells you nothing.
   2. **Fix stacking problems with `isolation: isolate`**, not bigger numbers —
      contain a component's internal z-order without leaking upward.
   3. **Lift with the cheapest tool.** For a hover lift, `transform: translateY`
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

Any ancestor with a `transform` (or `filter`, `perspective`, `will-change`,
`backdrop-filter`, `contain: paint`, or a non-`none` `translate`/`rotate`/
`scale`) becomes the containing block for `fixed` descendants — the modal now
scrolls with the page. Technically the containing block becomes that ancestor's
padding box, so `inset: 0` fills the wrapper instead of the screen. This bites
everyone once.

Diagnosis: your fixed element moves when it shouldn't, and an ancestor has a
transform — often an invisible one from a library's "layer promotion"
(`translateZ(0)` was the old performance advice, still in a lot of code).
Select the wrapper in devtools and search its computed styles for `transform`;
you will usually find it in seconds.

The fixes, in order of preference: remove the transform, move the fixed
element out of that subtree (render the modal on `document.body` — the
"portal" pattern every dialog library uses), or use `position: absolute`
against a fixed-shaped ancestor if the geometry allows.

## 9.5 Practical recipes

**A modal (structure matters):**

```html
<div class="modal-root">          <!-- position: fixed; inset: 0; z-index: var(--z-modal) -->
  <div class="modal-scrim"></div> <!-- absolute inset 0, dark overlay -->
  <div class="modal-card" role="dialog" aria-modal="true">…</div>
</div>
```

Keeping scrim + card inside one fixed root gives them one stacking context —
nothing on the page can accidentally paint over the card. Split them into two
fixed siblings and you are back to comparing contexts and hoping the numbers
line up.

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

The ribbon deliberately pokes outside the card and is rotated — `overflow:
hidden` turns a floating rectangle into a diagonal corner banner. Remove
`position: relative` and it flies to the page corner; remove `overflow` and it
hangs over the card's edge.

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

The `calc(100% + 6px)` keeps the menu glued to the trigger at any trigger
height, and the logical `inset-inline-start` keeps it on the correct side when
the interface flips to RTL.

## Where this shows up in real projects

1. **Sticky table headers** in a data grid: `thead th { position: sticky; top: 0 }`
   keeps column labels visible while hundreds of rows scroll past.
2. **Modal dialogs** with a dark scrim — one fixed root, one stacking context,
   card painted above the scrim (§9.5).
3. **Dropdown menus and tooltips** anchored to their trigger with `relative` on
   the wrapper and `absolute` on the panel.
4. **A fixed app header** that hides on scroll-down and returns on scroll-up —
   the class toggle changes `transform: translateY(-100%)`, not `top`.
5. **Mobile bottom action bars**: fixed to the viewport bottom, with page
   `padding-bottom` so content scrolls out from under it.
6. **Notification badges** on an avatar: `position: relative` on the avatar,
   `position: absolute; top/right` on the count bubble.
7. **"Sale" corner ribbons** on product cards, clipped by `overflow: hidden`.
8. **Back-to-top buttons and floating chat widgets**, fixed in a viewport
   corner and revealed with a class after the hero.
9. **A sticky table of contents** in docs like this one, pinned in the
    sidebar while the article scrolls.
10. **Overlay states** — skeletons, empty states, error panels — as
    `position: absolute; inset: 0` children that cover exactly their container.
11. **Toast notifications** stacked in a fixed corner, at a higher z-scale
    step than the modal so they read above dialogs.

## Common mistakes

Most positioning bugs are one of these. Match the symptom, read the cause,
apply the fix.

| Symptom | Why | Fix |
| --- | --- | --- |
| `z-index: 9999` does nothing | The element sits inside a stacking context whose own z-index loses the sibling comparison (the z-index betrayal) | Raise the *ancestor's* z-index, or add `isolation: isolate` to the component that keeps fighting you |
| A `position: fixed` header scrolls with the page | An ancestor has `transform`, `filter`, `perspective`, `backdrop-filter`, `will-change`, or `contain: paint` — it became the containing block | Remove the transform, or move the fixed element outside that subtree (render it on `body`) |
| A sticky element never sticks | No threshold (`top`/`bottom` missing), or an ancestor with `overflow: hidden` is the scrollport and never scrolls, or its parent is too short | Add `top: 0`, check the ancestor chain for `overflow`, confirm the parent has room |
| An absolute element jumps to the page corner | No positioned ancestor exists, so it fell back to the initial containing block | Put `position: relative` on the element you meant as the anchor |
| `top`/`left` on an element changes nothing | The element is `static` — offsets are ignored | Set `position: relative` (or the value you actually meant) |
| `z-index` on a plain block does nothing | `z-index` only applies to positioned elements — except flex/grid items, where it works | Add `position: relative`, or make the parent a flex/grid container |
| A dropdown appears under the page content | The dropdown's context is below another context in paint order | Give the wrapper a positioned + z-index pair from your z-scale |
| `left` and `right` both set, element on the wrong side | Over-constrained: with a `width`, `left` wins in LTR and `right` is ignored | Drop one of them, or remove the `width` and let it stretch |

Two deserve extra attention because they cost the most time.

**The z-index betrayal** is not a bug, and bigger numbers do not fix it. The
number is irrelevant across context boundaries — `isolation: isolate` on the
component, or a z-scale defined once in custom properties
([chapter 11](11-custom-properties.md)), is the fix that keeps working.

**The transform/fixed trap** is a silent one: the transform may have come from
a framework's "GPU acceleration" years ago, and your fixed modal still scrolls
with the page. When a fixed element misbehaves, inspect its ancestors before
touching the element itself.

## Practice

1. Build the four positions in one demo page: a relative nudge, an absolute
   ribbon, a fixed nav, and a sticky heading. Toggle each `position` value.
   Observe: `absolute` and `fixed` close the gap in flow; `sticky` keeps its
   space until you scroll past the threshold.
2. Reproduce the z-index betrayal: parent A (`z-index: 1`, child `9999`) vs
   parent B (`z-index: 2`, child `0`). Fix it with `isolation`, then with a
   bigger number — and see why the number is the worse fix. B's child should
   stay on top no matter how high the inner number goes.
3. Put `transform: translateZ(0)` on a wrapper around a `position: fixed` bar
   and scroll. Remove it and compare: the bar should switch from "scrolls with
   the wrapper" to "pinned to the viewport".
4. Make the modal from §9.5 and verify in devtools' Computed panel that the
   root creates exactly one stacking context containing scrim and card. Then
   give the card `z-index: 9999` and a sibling `z-index: 10000` — watch who
   wins.
5. Convert a real page's header from `fixed` to `sticky`, then add
   `overflow: hidden` to an ancestor. The header should stop pinning the moment
   the `overflow` appears; remove it and pinning returns.
6. Build the corner ribbon, delete `overflow: hidden` from `.card`, and watch
   the ribbon escape the card's edges. Restore it and confirm the diagonal
   clipping returns.
7. Create an absolute box with `left: 0; right: 0; width: 240px`, then the
   same without `width`. Observe which edge each one hugs — over-constrained
   resolution made visible.

## Questions

1. Name the five `position` values and say which ones remove an element from
   normal flow.
2. What makes an element the containing block for an absolutely-positioned
   child? Where does the browser fall back to if no ancestor qualifies?
3. Why does an element with `z-index: 9999` lose to an element with
   `z-index: 0` in a sibling's context?
4. List five things that create a stacking context, and say what
   `isolation: isolate` is for.
5. Why does a fixed header start scrolling with the page after someone adds
   `transform: translateZ(0)` to a wrapper?
6. When both `left` and `right` are set on an absolutely-positioned element
   that also has a `width`, which one wins in LTR, and what happens without
   the width?
7. What usually stops a `position: sticky` element from sticking, and how do
   you confirm it in devtools?

## Answers

1. **The five values.**

   ```css
   position: static;    /* in flow — the default; offsets ignored */
   position: relative;  /* in flow — offset from where it would have been */
   position: absolute;  /* OUT of flow — nearest positioned ancestor */
   position: fixed;     /* OUT of flow — the viewport */
   position: sticky;    /* in flow until its threshold, then pinned */
   ```

   `absolute` and `fixed` leave flow; `sticky` stays in flow and only *paints*
   over things once pinned.

2. **Containing blocks.** The nearest ancestor whose `position` is not
   `static`, using that ancestor's padding box:

   ```
   <section>  static     ← skipped
     <div class="anchor" style="position: relative">
       <span style="position: absolute; top: 0; left: 0">
         ↑ sits at .anchor's padding-box corner
   ```

   With no positioned ancestor the fallback is the initial containing block —
   viewport-sized, at the document root — which is why the element appears at
   the top of the page.

3. **Contexts are compared before children.** The browser compares A
   (`z-index: 1`) with B (`z-index: 2`), sees B paint later, then orders each
   context's children inside it. The `0` child rides along in the winning
   context; the `9999` child is locked in the losing one:

   ```
   A (z: 1)  ── child 9999   painted as one unit, first
   B (z: 2)  ── child 0      painted as one unit, second  ← visible on top
   ```

4. **Five context creators** (any five of): a positioned element with
   `z-index` ≠ `auto`, `opacity` < 1, non-`none`
   `transform`/`perspective`/`filter`/`backdrop-filter`, `will-change` of
   those, `isolation: isolate`, `contain: paint`, a flex/grid item with
   `z-index` ≠ `auto`, a top-layer `<dialog>`. `isolation: isolate` adds no
   side effects — no offset, no clipping, no layer promotion — which makes it
   the right tool for containing a component's z-order:

   ```css
   .component { isolation: isolate; }   /* internal z-index stays internal */
   ```

5. **A transformed ancestor becomes the containing block for fixed
   descendants.** `inset: 0` now fills the wrapper's padding box, not the
   viewport, so the element moves whenever the wrapper does — and the wrapper
   scrolls. Remove the transform, or move the element out of that subtree:

   ```css
   .wrapper { transform: none; }          /* fix 1: remove it */
   /* fix 2: render the fixed bar on <body>, outside .wrapper */
   ```

6. **`left` wins in LTR.** It is the inline-start edge, so the browser honors
   it and ignores `right` — silently. With no `width` nothing is
   over-constrained: the box stretches from `left` to `right` and fills the
   containing block:

   ```css
   .box { position: absolute; left: 0; right: 0; width: 240px; }  /* 240px, left-anchored */
   .box { position: absolute; left: 0; right: 0; }                /* stretches full width */
   ```

7. **Three usual suspects:** no threshold (`top`/`bottom` missing, so it
   behaves like `relative`); an ancestor with `overflow: hidden` that becomes
   a scrollport which never scrolls; a parent too short to travel in. Confirm
   with the `position` row of the Computed panel (`sticky` is there), then
   walk the ancestor chain for `overflow` and read the `top` value:

   ```css
   .toc { position: sticky; top: 12px; }   /* needs all three: sticky + threshold + scrolling parent */
   ```

## What you know now

- All five `position` values — what leaves flow, what anchors where.
- Containing blocks: nearest positioned ancestor's padding box, with the
  initial containing block as the fallback.
- Stacking contexts: who creates them, why your `9999` loses, paint order
  inside a context, and `isolation`.
- The transform/`fixed` containing-block trap, and how to diagnose it.
- Recipes: modals, ribbons, sticky headers, dropdowns.

Next: [Motion](10-motion.md) — transitions and animations that move pixels on
the GPU instead of janking the main thread.
