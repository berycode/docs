---
layout: default
title: Color and backgrounds
parent: CSS
nav_order: 4
---

# Color and backgrounds

Color is where a page stops being a document and starts being a *place*. This
chapter covers the formats you'll actually type, the gradients you'll actually
use, and the contrast rules that keep your page readable by everyone who shows
up.

## 4.1 The color formats

CSS accepts several ways to say "blue." Know four of them well:

```css
/* 1. Named colors — 148 of them, memorize ~10 */
color: rebeccapurple;   /* yes, it's real — named after Eric Meyer's daughter */
color: transparent;     /* really rgba(0,0,0,0), but special-cased */

/* 2. Hex — the lingua franca */
color: #ff6600;         /* RRGGBB */
color: #f60;            /* shorthand — same thing, halves expanded */
color: #ff6600cc;       /* RRGGBBAA alpha (8-digit hex) */

/* 3. RGB / RGBA — when you need to compute or animate channels */
color: rgb(255 102 0);
color: rgb(255 102 0 / 50%);      /* modern space-separated syntax with alpha */
color: rgba(255, 102, 0, 0.5);    /* legacy comma syntax, still fine */

/* 4. HSL / HSLA — the format humans reason in */
color: hsl(24 100% 50%);
color: hsl(24 100% 50% / 0.5);
```

**HSL is the one to reach for when you're *choosing* a color.** Hue (0–360,
around the color wheel), Saturation (0–100%, gray↔vivid), Lightness (0–100%,
black↔white):

```
 hsl(0   100% 50%)   red        hsl(120 100% 50%)  green
 hsl(40  100% 50%)   orange     hsl(240 100% 50%)  blue

        red
  magenta ─── orange
      │    ●     │
 blue ──── ● ─── yellow      hue = angle around the wheel
      │    ●     │
  violet ── cyan ─
        green
```

Because the three channels are independent *human* concepts, deriving a palette
is arithmetic instead of guessing: same hue, lighter lightness → a hover state;
same hue, lower saturation → a muted variant. Try that with hex and you'll be
rolling dice.

**Modern syntax (space-separated) is worth learning now:**
`rgb(255 102 0 / 50%)` — no commas, and alpha lives after a slash. It's shorter,
it composes (you can add `%` or `deg` units consistently across `rgb`, `hsl`,
`hsl`, `lab`, `oklch`…), and it's what you'll see in modern codebases.

## 4.2 The formats beyond the basics

```css
/* Relative colors — derive from another color (huge for theming) */
color: rgb(from rebeccapurple r g calc(b * 0.5));  /* half the blue */

/* Lab / LCH / Oklch — perceptually even color spaces */
color: oklch(70% 0.15 40);   /* lightness is ACTUALLY evenly spaced */
```

Why perceptual spaces matter: in `rgb` and `hsl`, moving lightness by 10% in two
different hues does *not* produce equal-looking brightness changes. `oklch` fixes
that — equal steps look like equal steps. For design systems (where you generate
50 shades of one hue), `oklch` is the format that makes "5% lighter" mean the
same thing everywhere:

```css
:root {
  --brand-100: oklch(95% 0.05 250);
  --brand-300: oklch(80% 0.08 250);
  --brand-500: oklch(65% 0.15 250);   /* same hue, stepped lightness */
  --brand-700: oklch(50% 0.15 250);
}
```

## 4.3 Alpha — transparency that composites correctly

```css
background: rgb(0 0 0 / 0.5);   /* 50% black over whatever is behind */
```

Alpha is *compositing*, not "50% opacity on the element." The whole element —
its background, its border, its text — renders at 50% against what's behind it.
If you want the *box* faded but its children at full strength, opacity belongs on
a parent, or you use `color-mix()` to bake alpha into the color itself.

Two classics:

```css
.overlay { background: rgb(0 0 0 / 0.6); }       /* modal scrim */
.card:hover { border-color: rgb(0 0 0 / 0.2); }  /* softer edge */
```

## 4.4 Backgrounds — the full picture

The `background` shorthand packs a lot of longhands:

```css
.hero {
  background: #fdf6e3 url("/hero.png") no-repeat center / cover;
  /*          color   image                  position / size  */
}
```

Longhands when you need them:

```css
.hero {
  background-color: #fdf6e3;
  background-image: url("/hero.png");
  background-repeat: no-repeat;
  background-position: center;        /* or 50% 50% — same thing */
  background-size: cover;             /* fill the box, crop overflow */
  background-attachment: fixed;       /* parallax-ish — use carefully */
}
```

| `background-size` | Meaning |
| --- | --- |
| `auto` | natural size |
| `cover` | scale to cover the box, crop what sticks out |
| `contain` | scale to *fit* inside, letterbox what's left |
| `50% 200px` | stretch to those dimensions (percent of the box) |

**The shorthand resets.** `background: url(x.png)` alone *removes* any
background-color you'd set before it (it resets the longhands you didn't write —
[chapter 1, §1.7](01-what-css-actually-does.md)). Order matters:

```css
.card { background: url(x.png) no-repeat; background-color: white; }  /* ✓ */
.card { background-color: white; background: url(x.png) no-repeat; }  /* ✗ white gone */
```

`background-attachment: fixed` produces the classic "parallax" feel — the
background stays put while the element scrolls. It's also a performance trap on
mobile (forces expensive repaints) and breaks `background-clip` tricks. Reach
for `transform`-based parallax ([chapter 10](10-motion.md)) on real projects.

## 4.5 Gradients — images made of math

Gradients are `background-image`, not `background-color` — which is why they
take position/size/repeat too.

```css
/* Linear — along an angle or line */
.badge {
  background: linear-gradient(135deg, gold, orange);
}

/* Radial — from a point */
.blob {
  background: radial-gradient(circle at 30% 30%, #fff, #ddd 70%, #bbb);
}

/* Conic — around a point (pie charts, spinners, color wheels) */
.donut {
  background: conic-gradient(gold 0 40%, orange 40% 100%);
}
```

The stop syntax is the key idea: `color start end` lets stops overlap for hard
edges:

```css
.stripe {
  background: linear-gradient(
    to right,
    gold 0 25%,          /* gold from 0% to 25% — four-value syntax */
    orange 25% 50%,
    crimson 50% 75%,
    black 75% 100%
  );
}
```

**Multiple layers** stack with commas — first listed paints on top:

```css
.card {
  background:
    linear-gradient(rgb(0 0 0 / 0.4), rgb(0 0 0 / 0.4)),  /* scrim */
    url("/photo.jpg") center / cover;
}
```

That's how you darken an image for text legibility without a second element.
It's also how a repeating pattern + tint combo works.

## 4.6 Color that includes everyone: contrast

WCAG (the accessibility guidelines) sets minimum contrast ratios for text:

| Context | Minimum ratio |
| --- | --- |
| Normal text (< 24px / 19px bold) | **4.5:1** (AA) |
| Large text (≥ 24px or ≥ 19px bold) | **3:1** (AA) |
| UI components and focus indicators | **3:1** (AA) |
| Enhanced (AAA, the gold standard) | 7:1 normal, 4.5:1 large |

Ratio runs 1:1 (invisible) to 21:1 (pure black on pure white). The punchline:

> **Pastel on white and light-gray-on-white are where pages fail.** If you're
> designing a "soft" palette, check every text color before you commit.

Quick sanity check without a tool: squint at the text. If it disappears into the
background when you squint, it fails. For real numbers, use your browser's
devtools — clicking a color swatch often shows the contrast ratio against its
background — or a dedicated checker on your palette.

Other contrast rules that aren't about color *per se* but bite the same way:

- **Never encode meaning in color alone.** Red/green status must also say
  "Failed"/"Passed" — ~8% of men have color vision deficiency.
- **Placeholder text is not a label.** It vanishes on typing and usually fails
  contrast; keep real `<label>`s.
- **`:focus-visible` must be visible** — a 3:1 focus ring against the
  surrounding background ([chapter 2, §2.4](02-selectors.md)).

## 4.7 Try it

1. Write the same color five ways (`#f60`, `rgb(255 102 0)`, `hsl(24 100% 50%)`,
   `oklch(...)`, `orange`) — confirm they render identically. Then change
   lightness by 10% in each and compare: which ones *look* like the same step?
2. Build a hover state by hand: a button whose background is exactly 10%
   darker, in both hex and `hsl`. Feel how much easier `hsl` is.
3. Compose a hero: photo + dark scrim + white heading, using **one element**
   with a layered `background`. Remove the scrim layer and see what happens to
   readability.
4. Check your favorite website's palette against AA (4.5:1). Find one color
   pairing that fails. Fix it and keep the vibe.
5. Make a conic-gradient donut chart from data you make up, with hard stops
   (`gold 0 40%, orange 40% 100%`).

## What you know now

- The four color formats and when each earns its use — `hsl`/`oklch` for
  choosing, hex for shipping, modern space syntax everywhere.
- Alpha compositing, background shorthand resets, and `cover` vs `contain`.
- Gradients as layered background images with stop arithmetic.
- WCAG contrast numbers — and that color alone must never carry meaning.

Next: [Typography](05-typography.md) — the properties that make text a pleasure
to read, and the ones that seem like they should work but don't.
