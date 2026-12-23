---
layout: default
title: The box model
parent: CSS
nav_order: 3
---

# The box model

Every single thing on a web page is a rectangle. Text, images, the little heart
button, the video — all boxes. Not because designers love rectangles, but because
the layout engine computes geometry box by box, and a box has four edges. Once this
fact lands, half of CSS stops being mysterious.

In this chapter we take that box apart layer by layer: what `width` actually
measures (probably not what you assume), why a card you sized at 300px renders
344px wide, why two 30px margins produce a 30px gap instead of 60px, and what
happens when content refuses to fit. Keep devtools open — every idea comes with
code you can paste into a scratch file.

A box is four concentric layers:

```
┌────────────────────────── margin (transparent) ──────────────────────────┐
│  ┌────────────────────── border (visible edge) ──────────────────────┐   │
│  │  ┌────────────────── padding (breathing room) ─────────────────┐  │   │
│  │  │                                                            │  │   │
│  │  │              content (your text, img, video)               │  │   │
│  │  │                                                            │  │   │
│  │  └────────────────────────────────────────────────────────────┘  │   │
│  └──────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Content** — the stuff: text, an image's pixels, a video frame.
- **Padding** — space *inside* the border, around the content. Backgrounds paint
  under padding. "This card needs air."
- **Border** — the drawn edge between padding and the outside world.
- **Margin** — space *outside* the border, between this box and its neighbors.
  Always transparent. "These two cards need distance."

The four properties that control them:

```css
.box {
  width: 300px;        /* content width — by default! */
  padding: 16px;       /* shorthand: all sides */
  border: 2px solid black;
  margin: 24px;        /* shorthand: all sides */
}
```

Two facts worth locking in. Padding and margin accept percentages, but the
percentage resolves against the containing block's **width** — even the vertical
ones:

```css
.box { width: 400px; padding: 10%; }
/* Output: 40px left/right, and also 40px top/bottom. Vertical padding never
   resolves against height. */
```

And margin is *always* transparent — there is no `margin-color`. If you can see a
color there, you're looking at padding.

## 3.1 `box-sizing` — the decision that changes everything

Here is the sentence that has saved countless hours: **by default, `width` sets the
content box only.** Padding and border are added *on top*.

```css
.card {
  width: 300px;
  padding: 20px;
  border: 2px solid black;
  /* Total width on screen: 300 + 20+20 + 2+2 = 344px. You asked for 300. */
}
```

`box-sizing` changes what `width` means:

```css
.card {
  box-sizing: border-box;   /* width NOW includes padding + border */
  width: 300px;
  padding: 20px;
  border: 2px solid black;
  /* Total width on screen: 300px. Content area shrinks to 256px. */
}
```

Drawn side by side, same `width: 300px`:

```
content-box (default)                 border-box

│←──────────── 300px ────────────→│   │←──────────── 300px ────────────→│
┌───────────────────────────────┐     ┌───────────────────────────────┐
│▓▓▓▓▓▓▓▓▓▓▓▓ padding ▓▓▓▓▓▓▓▓▓│     │▓▓▓▓▓▓▓▓▓▓▓▓ padding ▓▓▓▓▓▓▓▓▓│
│▓┌───────────────────────────┐▓│     │▓┌───────────────────────────┐▓│
│▓│        content 300px      │▓│     │▓│       content 256px       │▓│
│▓└───────────────────────────┘▓│     │▓└───────────────────────────┘▓│
│▓▓▓▓▓▓▓▓▓▓▓▓ padding ▓▓▓▓▓▓▓▓▓│     │▓▓▓▓▓▓▓▓▓▓▓▓ padding ▓▓▓▓▓▓▓▓▓│
└───────────────────────────────┘     └───────────────────────────────┘
   total: 344px                         total: 300px
```

You can watch it happen:

```html
<style>
  .card { width: 300px; padding: 20px; border: 2px solid black; background: #f4f4f4; }
  .card.border-box { box-sizing: border-box; }
</style>
<div class="card">content-box: measures 344px</div>
<div class="card border-box">border-box: measures 300px</div>
<!-- Output: same declared width, padding, and border — different totals. The
     second div's content area is 44px narrower. -->
```

`border-box` is so obviously what you almost always want that the modern starter
stylesheet begins with:

```css
*,
*::before,
*::after {
  box-sizing: border-box;
}
```

That universal rule is one of the few places `*` earns its keep — it makes every
element interpret `width` the way you meant it. From then on, `width: 300px` means
the element *is* 300px wide, whatever you put inside its edges. `box-sizing` isn't
inherited by default, which is exactly why the reset also names `::before` and
`::after`: pseudo-elements are boxes too, and they'd keep the old math.

> **The gotcha:** if you add that reset halfway through a project, boxes that
> relied on the old math will shrink (their padding now eats into width). Change
> `box-sizing` at the start, not in the middle — or change it and re-check every
> layout once.

## 3.2 How widths actually resolve

Boxes don't all behave the same. The display type decides:

```css
display: block;        /* takes full width available, height from content
                          (div, p, h1–h6, section, li… defaults) */
display: inline;       /* flows with text, width from content, NO vertical
                          padding/margin (a, span, strong… defaults) */
display: inline-block; /* flows with text, but accepts width/height/padding
                          like a block */
display: flex;         /* a block-level flex container — chapter 6 */
display: grid;         /* a block-level grid container — chapter 7 */
```

The rules for block boxes:

- **`width` is a suggestion the browser takes seriously** — but if content forces
  it wider (a long unbreakable string), the box grows. Add `max-width: 100%` to
  keep media from escaping.
- **`height: auto`** means "grow to fit content." Set an explicit height and
  content that overflows will spill out — see `overflow` below.
- **`margin: 0 auto`** centers a block box that has a width: auto left/right
  margins split the remaining space equally. This only works on *block* boxes with
  a *width* — inline elements laugh at `margin: 0 auto`.

```css
.centered { display: block; width: 640px; margin: 0 auto; }
/* Output: the box sits centered. Give the same rule to a <span> and nothing
   happens — inline boxes don't consume a line's width, so there's no leftover
   space to split. */
```

Inline boxes are the source of a classic confusion: **vertical padding renders
(visually) but doesn't affect layout** — the line box above and below doesn't move,
so your padding overlaps neighbors instead of pushing them.

```html
<style>.badge { background: gold; padding: 12px 8px; }</style>
<span class="badge">New</span> and some text after it.
<!-- Output: the gold background bleeds over the lines around it. The lines
     themselves did not move. -->
```

If you need padding to count, the element needs `display: inline-block` or
`display: block`.

Flex and grid items (chapters 6 and 7) have a related trap: their automatic
minimum size, `min-width: auto`, lets a long word refuse to shrink and push the
row wide. The fix is `min-width: 0` on the item — that behavior comes from the
box model.

## 3.3 Margin collapse — yes, it's supposed to do that

Adjacent vertical margins don't add up. They **collapse**: the larger one wins.

```
  <p style="margin-bottom: 20px">Paragraph A</p>
  <p style="margin-top: 30px">Paragraph B</p>

  What you'd expect:  20 + 30 = 50px between them
  What you get:       max(20, 30) = 30px
```

```
   A's margin (20)   B's margin (30)
        │                │
        ▼                ▼
   ─────┤   overlap   ├───
        ◄── 30px total ──►
```

You can reproduce it in ten lines:

```html
<style>p { margin: 30px 0; }</style>
<p>Paragraph A</p>
<p>Paragraph B</p>
<!-- Output: the gap between them measures 30px, not 60px. -->
```

It happens between:

1. **Sibling boxes** — bottom margin of one meets top margin of the next.
2. **Parent and first/last child** — a parent with no border/padding/`display:
   flow-root` lets its first child's top margin escape *through* it (the parent's
   top margin is effectively the child's). Same at the bottom.
3. **Empty boxes** — two empty blocks' margins collapse into one.

It does **not** happen with flex/grid children (they're placed, not flowed), or
when something separates the margins — a border, padding, `overflow: hidden`, or
`display: flow-root` on the parent.

**Why does the spec do this?** Think of paragraphs in a manuscript: the gap between
them is *one* gap, authored once from either side. If margins added, a
`margin: 1em` default on every paragraph would double every gap the moment two
paragraphs sat next to each other, and authors would fight the defaults forever.
Collapsing makes the *gap* a single value with two possible authors.

**How to deal with it in practice:**

- Design gaps as *one* margin, not two. Put `margin-block: 1em` on your text
  elements and stop assigning top margins to elements that follow siblings.
- If you need parent-relative spacing that doesn't escape, give the parent
  `display: flow-root` (the modern, purpose-built fix) or padding/border:

  ```css
  .card { display: flow-root; }   /* contains children's margins — no hacks */
  ```

  `flow-root` does exactly one thing: establish a block formatting context so
  children's margins stay inside. `overflow: hidden` contains them too, but also
  clips your shadows — reach for it only when you were going to clip anyway.

- When debugging "why is this gap 30 and not 50?", select the element and look at
  the Computed panel's margin diagram — devtools draws collapsed margins as a
  single arrow. That arrow is the tell.

## 3.4 Overflow — what happens when content doesn't fit

Set a height and content grows past it, and you get the default behavior:
**visible overflow** — content spills over whatever's below. Usually that looks
like a bug, because it is one.

```css
.comment-box {
  height: 120px;
  overflow: auto;     /* scroll when content exceeds the box */
}
```

| Value | Behavior |
| --- | --- |
| `visible` | default — spills out |
| `hidden` | clipped, no scrollbars (also creates a scroll container!) |
| `scroll` | scrollbars always, even when empty |
| `auto` | scrollbars only when needed |
| `clip` | like `hidden` but hard-clips, no programmatic scrolling |

`scroll` vs `auto` is a design decision: `scroll` reserves the gutter permanently,
so content never shifts sideways when a scrollbar appears; `auto` shows scrollbars
only when needed, cleaner but prone to a one-pixel jump. `clip` hard-clips with no
scrolling at all, and unlike `hidden` it doesn't create a scroll container.

Two traps live here:

1. **`overflow: hidden` on one axis forces `auto`-ish behavior on the other.** If
   you set `overflow-x: hidden` and leave `overflow-y` visible, the browser
   computes `overflow-y` to `auto` — you accidentally created a scroll region.

   ```css
   .wrapper { overflow-x: hidden; }
   /* Output: computed overflow-y is now auto — a vertical scrollbar and a
      programmatically scrollable element you never asked for. */
   ```

   The clean fix is `overflow-x: clip`: the `clip`/`visible` pair is allowed to
   coexist, so you clip horizontally while the other axis stays genuinely visible.

2. **`overflow: hidden` contains margins** — handy when you *want* to stop margin
   collapse (though `display: flow-root` is the scalpel for that; `overflow: hidden`
   is the sledgehammer that also clips shadows).

Related tools for keeping boxes polite:

```css
img, video { max-width: 100%; height: auto; }   /* never wider than parent */
.long-url { overflow-wrap: anywhere; }           /* break long strings */
.pre { white-space: pre-wrap; }                  /* preserve, but still wrap */
```

That first line matters more than it looks. An image's intrinsic width is a hard
number — 1600px of pixels doesn't reflow because the column is 400px wide.
`max-width: 100%` caps it at the parent and `height: auto` keeps the aspect ratio;
drop the `height` and you get a squashed image.

## 3.5 Border vs outline — drawn edge, different jobs

`border` is part of the box: it pushes layout, it's inside the margin, it can have
a radius. `outline` is drawn *on top of* the box's edge, outside the border (or
overlapping), **and it never affects layout** — which is exactly why it's the
right tool for focus rings:

```css
.button:focus-visible {
  outline: 3px solid black;     /* ring appears, nothing moves */
  outline-offset: 2px;          /* breathe away from the border */
}
```

```
          margin
   ┌─────────────────────────┐
   │  ┌──── border ────────┐ │
   │  │  ┌── padding ────┐ │ │
   │  │  │   content     │ │ │   outline: dashed — drawn here,
   │  │  └───────────────┘ │ │   offset outward, zero layout cost
   │  └────────────────────┘ │
   └─────────────────────────┘
```

Change that rule to `border: 3px solid black` and the button grows by 6px every
time it takes focus — the layout shivers on every tab press. Outline doesn't, and
that's the whole reason focus indicators are outlines.

Also know `border-radius` (rounds corners — note that it rounds the *border* and
the *background* together; there's no "radius on background only"), and the
shorthand's three slots:

```css
border: 2px solid black;          /* width style color */
border-top-left-radius: 8px;
border: 2px dashed rgba(0,0,0,.3); /* yes, alpha works in border color */
```

Radius has no place in the border shorthand, so `border: 2px solid` leaves any
radius you set untouched. Of the styles, `solid`, `dashed`, and `dotted` are the
three you'll actually ship.

## 3.6 Margin and padding shorthand — the four-value clock

Both shorthands read clockwise from the top:

```css
margin: 10px 20px 30px 40px;
/*      top  right bottom left */

margin: 10px 20px;      /* top/bottom 10, left/right 20 */
margin: 10px 20px 30px; /* top 10, left/right 20, bottom 30 */
```

Misreading the clock is silent: `margin: 0 0 24px` means "no top, no sides, 24px
bottom," not the balanced spacing a hurried glance suggests. When a gap looks
wrong, read the values right to left before blaming the cascade.

There are also logical shorthands that follow the *writing direction* instead of
the compass — `margin-block` (top/bottom in horizontal text), `margin-inline`
(left/right), `padding-block-start`, and the one-value forms:

```css
.card { margin-block: 1rem; margin-inline: auto; }
```

For right-to-left languages (`dir="rtl"`), physical `margin-left` stays on the
left; `margin-inline-start` flips to the right side automatically. New code
leaning toward logical properties pays off the day you support Arabic or Hebrew.

```css
.sidebar { margin-left: 24px; }        /* gap on the left, in every language */
.sidebar { margin-inline-start: 24px; } /* mirrors itself in RTL */
```

## 3.7 Shadows, radius, and where paint happens

Three things on a box are about *painting* rather than geometry.

**Backgrounds paint under everything.** `background-color` fills the padding box
and extends under the border by default (`background-clip: border-box`), and layers
paint in declaration order — first listed on top, which chapter 4 exploits for
scrims over photos.

**Shadows never affect layout.** `box-shadow` draws outside the border (or inside,
with `inset`) and the neighboring boxes do not move one pixel:

```css
.note {
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.15);
  /* Output: a soft shadow under the card. Measure the next element — unchanged. */
}
.note.pressed {
  box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.2);
  /* Output: shadow drawn inside the border, like the card is dented. */
}
```

The shorthand reads `offset-x offset-y blur spread color`. Most people forget
spread exists — `0 0 0 3px gold` draws a crisp 3px ring with no blur, a focus
indicator that never shifts layout. Shadows follow `border-radius`, so a rounded
card gets a rounded shadow.

**Outlines paint on top of everything** and, in modern browsers, follow the border
radius too. Older browsers drew them as sharp rectangles.

## 3.8 Sizing limits that keep boxes honest

Once you know the four layers, these rules keep real content inside them:

```css
img, video { max-width: 100%; height: auto; }  /* media never escapes */
.thumb {
  width: 200px;
  aspect-ratio: 16 / 9;   /* Output: 200 × 112.5px — height computed for you */
}
.pill  { width: fit-content; }                  /* shrink to content, block-level */
.column { width: clamp(280px, 60vw, 720px); }   /* bounded fluid width */
```

Details that trip people:

- `aspect-ratio` is a *proposal*: an explicit height overrides it on that axis.
  Paired with `max-width: 100%`, it reserves space for responsive media without
  hardcoding heights.
- `width: fit-content` gives a block box that hugs its content — unlike
  `inline-block`, it stacks on its own line and honors vertical margins. It's the
  "centered box only as wide as it needs to be" tool, usually with
  `margin-inline: auto`.
- `min-height` sets a floor without a ceiling. Cards in a flex or grid row stretch
  to the tallest sibling by default, so `min-height` stops short cards collapsing
  while letting tall content grow.

## Where this shows up in real projects

1. **Card components.** A spec says "card is 320px wide" with 24px padding and a
   1px border. Without `border-box` the shipped card is 370px and the grid
   overflows by one column — the most common box-model bug in real codebases.
2. **Email templates.** Many clients only implement content-box math, so you size
   tables as if padding were additive, then adjust when the layout moves to the web.
3. **Design systems.** Tokenized padding only produces predictable widths if every
   component agrees on `box-sizing`. One straggler breaks the row.
4. **Photo galleries.** `max-width: 100%; height: auto` is what stops a 4000px
   camera original from shattering a 700px column.
5. **Comment boxes, chat panes, log viewers.** Fixed height plus `overflow: auto`
   is the pattern; `scroll` vs `auto` decides whether the layout jumps when a
   scrollbar appears.
6. **Focus indicators.** Every form draws its ring with `outline` +
   `outline-offset` because a border-based ring nudges layout on every tab press.
7. **Markdown-rendered content.** Long URLs and commit hashes blow out containers
   unless `overflow-wrap: anywhere` is set on the prose styles.
8. **RTL localization.** Teams supporting Arabic or Hebrew rewrite every
   `margin-left` by hand unless the CSS used logical properties from the start.
9. **Modals and drawers.** The overlay sets `overflow: hidden` on the body to stop
   background scroll; the modal body gets its own `overflow: auto` — two boxes,
   two decisions.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| Card renders wider than its declared `width` | Default `content-box` adds padding and border on top | `*, *::before, *::after { box-sizing: border-box }` at the top of the stylesheet |
| Gap between paragraphs is 30px, not 60px | Adjacent vertical margins collapse to the larger value | Design one margin per gap; don't stack top and bottom margins |
| First child's top margin escapes its parent | Margin collapses through a parent with no border, padding, or block formatting context | `display: flow-root` on the parent (or `overflow: hidden` if you also want clipping) |
| `overflow-x: hidden` gave you a vertical scrollbar | A non-`visible` value on one axis forces the other to compute to `auto` | Use `overflow-x: clip`, or declare both axes explicitly |
| Focus ring makes the button jump | The ring was drawn with `border`, which is part of layout | `outline` + `outline-offset` — paint without geometry |
| Inline element's padding overlaps the lines around it | Inline boxes paint padding but don't affect line box height | `display: inline-block` (or `block`) when padding must push |
| Image overflows its column | Intrinsic image width ignores the container | `max-width: 100%; height: auto` on media |
| `margin: 0 auto` doesn't center anything | The element is inline, or has no definite width | `display: block; width: <something>` first, then center |
| Long URL pushes the page sideways | `width` is only a suggestion against unbreakable content | `overflow-wrap: anywhere` on text containers |

## Practice

1. Build a `.box` with `width: 300px; padding: 20px; border: 2px solid`, measure
   it in devtools, then add `box-sizing: border-box` and measure again.
   *Observe: 344px becomes 300px — only the content area changes size.*
2. Put two `<p>`s with `margin: 30px 0` next to each other. Confirm the gap is 30,
   not 60. Add `border-top` to the second and re-measure. *Observe: the border
   separates the margins, so they stop collapsing and the gap becomes 60px.*
3. Nest `<p style="margin-top: 40px">` inside a plain `<div>` with no padding or
   border — watch the margin escape. Fix it with `display: flow-root`, then with
   `padding-top: 1px`. *Observe: both make the parent grow to contain the 40px.*
4. Give an image `width: 100%` inside a fixed 200px box, then `max-width: 100%;
   height: auto`. Break it with `height: 100px`. *Observe: the fixed height
   squeezes the image; `height: auto` restores the proportions.*
5. Write `margin: 10px 20px 30px 40px` and, without looking, predict which side
   gets 40px. Check with devtools' box model diagram, then convert the rule to
   `margin-block` / `margin-inline` and confirm identical rendering.
6. Set `overflow-x: hidden` on a tall container and scroll it. Find the phantom
   vertical scrollbar. Swap in `overflow-x: clip` and confirm the vertical axis is
   visible again while the horizontal clip still works.
7. Make a button that changes size when focused (use a 3px `border`), then
   rebuild the focus state with `outline: 3px solid; outline-offset: 2px`.
   *Observe: the outline version keeps the layout perfectly still.*
8. Create a card with `box-shadow: 0 0 0 4px gold` — no blur, no offset. Then add
   `border-radius: 999px`. *Observe: the shadow becomes a ring that follows the
   rounded shape, and nothing around the card moved.*

## Questions

1. By default, what does `width: 300px` measure on a box that also has 20px
   padding and a 2px border? What is the element's total width?
2. What does the universal `box-sizing` reset do, and why does it include
   `::before` and `::after`?
3. Two paragraphs have `margin-bottom: 20px` and `margin-top: 30px`. What is the
   measured gap between them, and what is the rule called?
4. Name two things that stop margin collapse between a parent and its first child.
5. You set `overflow-x: hidden` and got an unwanted vertical scrollbar. Why, and
   what is the modern fix?
6. Why is `outline`, not `border`, the correct property for a focus ring?
7. In the four-value shorthand `margin: 10px 20px 30px 40px`, which value applies
   to the left side?

## Answers

1. **`width` measures the content box only** in the default `content-box`
   sizing, so the total is `300 + 20 + 20 + 2 + 2 = 344px`.

   ```css
   .card {
     box-sizing: border-box;
     width: 300px;
     padding: 20px;
     border: 2px solid black;
     /* Output: total width 300px; content area 256px. */
   }
   ```

2. It makes `width` (and `height`) include padding and border for every element,
   so declared sizes are final sizes. Pseudo-elements are boxes too — without
   `*::before, *::after` they'd keep content-box math and size differently from
   their parents.

3. **30px** — the margins **collapse** and the larger wins.

   ```html
   <style>p { margin: 30px 0; }</style>
   <p>A</p><p>B</p>
   <!-- Output: 30px gap, not 60px. -->
   ```

4. Any separator between them: `display: flow-root` on the parent, or
   padding/border/`overflow: hidden`. With none of those, the child's margin
   escapes through the parent's edge.

   ```css
   .parent { display: flow-root; }  /* child's margin stays inside */
   ```

5. When one axis is not `visible`, the browser computes the `visible` axis to
   `auto` — you silently created a scroll container. The modern fix is
   `overflow-x: clip`, because `clip` may coexist with `overflow-y: visible`.

   ```css
   .wrapper { overflow-x: clip; }  /* clipped sideways, no phantom scrollbar */
   ```

6. An outline is painted without participating in layout, so the ring appears
   without resizing or shifting the control on focus. A border is part of the box
   and would grow it on every focus event.

   ```css
   .button:focus-visible { outline: 3px solid black; outline-offset: 2px; }
   /* Output: ring appears, geometry unchanged. */
   ```

7. **40px** — the shorthand reads clockwise from the top: 10 top, 20 right,
   30 bottom, 40 left.

   ```css
   .box { margin: 10px 20px 30px 40px; }  /* left = 40px */
   .box { margin-block: 10px 30px; }      /* same vertical values, logical */
   ```

## What you know now

- The four layers: content, padding, border, margin — and what paints where.
- `box-sizing: border-box` and the one-line reset that makes `width` mean what
  you think.
- Margin collapse: when, why, and the two legitimate fixes.
- Overflow values, the `overflow-x/y` coupling (and `clip` as the escape hatch),
  and media-proof sizing.
- Border vs outline, and why focus rings use outline.
- Shadows and outlines are paint — they never move geometry.
- Shorthand clocks and logical properties.

Next: [Color and backgrounds](04-color-and-backgrounds.md) — choosing colors that
work together (and don't exclude anyone), gradients, and the `background`
shorthand's many settings.
