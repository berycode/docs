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
element on the page interpret `width` the way you meant it. From then on, `width:
300px` means the element *is* 300px wide, whatever you put inside its edges.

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

Inline boxes are the source of a classic confusion: **vertical padding renders
(visually) but doesn't affect layout** — the line box above and below doesn't move,
so your padding overlaps neighbors instead of pushing them. If you need padding to
count, the element needs `display: inline-block` or `display: block`.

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

Two traps live here:

1. **`overflow: hidden` on one axis forces `auto`-ish behavior on the other.** If
   you set `overflow-x: hidden` and leave `overflow-y` visible, the browser
   computes `overflow-y` to `auto` — you accidentally created a scroll region.
2. **`overflow: hidden` contains margins** — handy when you *want* to stop margin
   collapse (though `display: flow-root` is the scalpel for that; `overflow: hidden`
   is the sledgehammer that also clips shadows).

Related tools for keeping boxes polite:

```css
img, video { max-width: 100%; height: auto; }   /* never wider than parent */
.long-url { overflow-wrap: anywhere; }           /* break long strings */
.pre { white-space: pre-wrap; }                  /* preserve, but still wrap */
```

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

Also know `border-radius` (rounds corners — note that it rounds the *border* and
the *background* together; there's no "radius on background only"), and the
shorthand's three slots:

```css
border: 2px solid black;          /* width style color */
border-top-left-radius: 8px;
border: 2px dashed rgba(0,0,0,.3); /* yes, alpha works in border color */
```

## 3.6 Margin and padding shorthand — the four-value clock

Both shorthands read clockwise from the top:

```css
margin: 10px 20px 30px 40px;
/*      top  right bottom left */

margin: 10px 20px;      /* top/bottom 10, left/right 20 */
margin: 10px 20px 30px; /* top 10, left/right 20, bottom 30 */
```

There are also logical shorthands that follow the *writing direction* instead of
the compass — `margin-block` (top/bottom in horizontal text), `margin-inline`
(left/right), `padding-block-start`, and the one-value forms:

```css
.card { margin-block: 1rem; margin-inline: auto; }
```

For right-to-left languages (`dir="rtl"`), physical `margin-left` stays on the
left; `margin-inline-start` flips to the right side automatically. New code
leaning toward logical properties pays off the day you support Arabic or Hebrew.

## 3.7 Try it

1. Build a `.box` with `width: 300px; padding: 20px; border: 2px solid`. Measure
   it in devtools. Now add `box-sizing: border-box` and measure again. Explain
   the difference out loud.
2. Put two `<p>`s with `margin: 30px 0` next to each other. Measure the gap —
   confirm it's 30, not 60. Now add `border-top` to the second and re-measure.
   Why did it change?
3. Nest a `<p style="margin-top: 40px">` inside a plain `<div>` with no padding
   and no border — watch the margin escape the parent. Fix it two ways:
   `display: flow-root` on the parent, and `padding-top: 1px` on the parent.
   Compare the results (nearly identical — know both).
4. Give an image `width: 100%` inside a fixed 200px box, then `max-width: 100%;
   height: auto`. Break it deliberately with `height: 100px` and watch the
   distortion. Now you understand why aspect-ratio exists.

## What you know now

- The four layers: content, padding, border, margin — and what paints where.
- `box-sizing: border-box` and the one-line reset that makes `width` mean what
  you think.
- Margin collapse: when, why, and the two legitimate fixes.
- Overflow values, the `overflow-x/y` coupling, and media-proof sizing.
- Border vs outline, and why focus rings use outline.
- Shorthand clocks and logical properties.

Next: [Color and backgrounds](04-color-and-backgrounds.md) — choosing colors that
work together (and don't exclude anyone), gradients, and the `background`
shorthand's many settings.
