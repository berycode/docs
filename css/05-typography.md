---
layout: default
title: Typography
parent: CSS
nav_order: 5
---

# Typography

Nobody reads a page with bad typography for longer than they have to. Most of
typography in CSS is four properties doing 90% of the work: `font-family`,
`font-size`, `font-weight`, `line-height`. This chapter explains those, then the
web-font pipeline, then the properties that confuse everyone at least once.

## 5.1 The core four

```css
body {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 16px;
  font-weight: 400;
  line-height: 1.6;
}
```

**`font-family` is a stack, resolved left to right.** The browser uses the first
font on the system that exists. That's why you always end with a generic family
(`serif`, `sans-serif`, `monospace`) — the guaranteed fallback:

```css
font-family: "Inter", -apple-system, "Segoe UI", Roboto, sans-serif;
```

Practical rules:

- **Quote any name with spaces**: `"Segoe UI"`, `"Source Sans 3"`.
- **Put the fancy font first, the safe one last.** Systems differ; the stack is
  your portability layer.
- **Different fonts per language** is normal: `font-family: "Noto Sans", "Noto
  Sans JP", sans-serif;` — the browser falls through per-glyph, so Latin comes
  from the first font and Japanese from the second.

**`font-size`** — pixels work, but rem is friendlier:

```css
h1 { font-size: 2rem; }     /* 2× the root size (usually 32px) */
p  { font-size: 1rem; }
small { font-size: 0.875rem; }  /* 14px at default root */
```

Rems scale with the user's browser default font size — an accessibility win —
and make a whole-page font change a one-line edit. (See
[chapter 8](08-responsive-design.md) for fluid sizes with `clamp()`.)

**`line-height`** — the property with the biggest payoff per character. It's
*unitless* in the best form:

```css
line-height: 1.6;    /* 160% of the font size — scales with any font-size */
line-height: 24px;   /* fixed — now every size needs its own value */
line-height: 160%;   /* also works, same idea */
```

Unitless wins because it's *relative to the element's own font size* — one value
works from `0.75rem` to `3rem`. Guidance: **1.4–1.7 for body text**, tighter
(1.1–1.3) for headlines, and remember that `line-height` is inherited as a
*number*, so it keeps working down the tree.

> **The gotcha:** `line-height` on a parent is inherited as a computed *length*
> in some engines for percentage values, which then fails to scale in children.
> Unitless sidesteps the whole issue.

**`font-weight`** — 400 is normal, 700 is bold; 100–900 are available if the
font ships those weights:

```css
h1 { font-weight: 800; }
.label { font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; }
```

Two traps:

1. **Faux bold.** Ask for `font-weight: 700` from a font that only has 400 and
   the browser *simulates* bold by smearing the glyphs. It looks bad. Load the
   real weight (see fonts below).
2. **`b`/`strong` are semantic, not stylistic.** They render bold by default;
   if you un-bold them, screen readers still announce the emphasis.

## 5.2 Getting web fonts in

Modern CSS has two routes: load a file yourself, or ask a service. Self-hosting
is the norm for production (no third-party request, full control):

```css
@font-face {
  font-family: "Inter";
  src: url("/fonts/Inter-var.woff2") format("woff2-variations");
  font-weight: 100 900;          /* this file covers the whole range */
  font-style: normal;
  font-display: swap;            /* render with fallback, swap when ready */
}

body { font-family: "Inter", sans-serif; }
```

Or the shorthand for a service (Google Fonts gives you a `<link>`; you can also
write `@import` — but remember [chapter 1](01-what-css-actually-does.md): `@import`
serializes loading):

```css
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap");
```

**`font-display: swap` is the important line.** It tells the browser: show the
fallback text immediately, swap in the real font when it loads. The alternative —
`block` — shows *invisible* text for up to 3 seconds (FOIT). Swap causes a brief
re-render (FOUT) but never hides your content. Almost always `swap`.

**Subsetting** matters for performance: a full Latin+CJK font can be several
megabytes. Serve only the characters you need (`unicode-range` in `@font-face`
tells the browser which file covers which characters), or use a service that
serves subsets on demand.

## 5.3 The properties that lie

### `vertical-align`

It does **not** vertically center text in a box. It aligns an *inline-level*
box within its line box — which is why your `vertical-align: middle` on a div
does nothing (divs are block-level; the property doesn't apply the way you
think):

```css
img { vertical-align: middle; }     /* image sits mid-line — legit use */
td  { vertical-align: top; }        /* table cells — the classic use */
span { vertical-align: super; }     /* raises text like <sup> */
```

To center something in a box, you want flexbox or grid:
`display: grid; place-items: center;` ([chapter 6](06-flexbox.md)).

### `letter-spacing` and `text-transform`

Small levers, big effect:

```css
.eyebrow {
  text-transform: uppercase;
  letter-spacing: 0.12em;
  font-size: 0.75rem;
  font-weight: 600;
}
```

Letter-spacing applies to the space *after* each glyph (including the last one,
which is why centered text with letter-spacing looks slightly off — a known
quirk; nudge with a negative `margin-inline-end` or accept it).

### `text-align` vs `display`

`text-align: center` centers *inline content inside a block*. It does nothing
for the block itself (that's `margin: 0 auto`) and nothing for a grid/flex child
(that's `justify-content`/`align-items` in chapters 6–7).

```css
.container { max-width: 60ch; margin-inline: auto; }  /* center the container */
.container > * { text-align: center; }                /* center its text */
```

`6ch`/`60ch` is a nice trick: measure text columns in *characters* — `ch` is the
width of the `0` glyph, and 60–75ch is the readable line-length range.

## 5.4 Type scale and rhythm

You don't need a tool; you need a ratio. A modular scale multiplies:

```css
:root {
  --step-0: 1rem;        /* 16px */
  --step-1: 1.25rem;     /* 20px */
  --step-2: 1.563rem;    /* 25px */
  --step-3: 1.953rem;    /* 31px */
  --step-4: 2.441rem;    /* 39px */
}
h1 { font-size: var(--step-4); }
h2 { font-size: var(--step-3); }
h3 { font-size: var(--step-2); }
p  { font-size: var(--step-0); }
```

(Ratio 1.25 — each step is 25% bigger. Ratios between 1.15 and 1.333 all feel
reasonable; pick one and stay with it.)

Vertical rhythm pairs with it: space *between* elements as multiples of your
line-height (e.g. `margin-block: 1.5rem` on paragraphs, `3rem` before sections).
Consistent spacing is half of "this looks designed."

**Heading defaults:** browsers give every heading a `margin-block-start`/`end`
that doesn't match your line-height rhythm. Reset them on your headings:

```css
h1, h2, h3, h4 { margin-block: 1.5em 0.5em; }
h1 { margin-block-start: 0; }   /* first heading hugs the top */
```

## 5.5 A readable-text checklist

Run this on any page of prose:

- [ ] Line length 45–75 characters (`max-width: 65ch`).
- [ ] `line-height` 1.5–1.7 for body, unitless.
- [ ] Real font weights loaded (no faux bold).
- [ ] `font-display: swap` so text never goes invisible.
- [ ] Contrast ≥ 4.5:1 ([chapter 4](04-color-and-backgrounds.md)).
- [ ] Headings have deliberate, consistent margins.
- [ ] Links distinguishable by more than color alone (underline is fine and
      honest).
- [ ] `::selection` doesn't embarrass you (light gold background, dark text —
      browsers let you style it: `::selection { background: gold; }`).

## 5.6 Try it

1. Set a paragraph to `font-family: serif` vs `sans-serif` vs `monospace` at the
   same size — read a full paragraph in each. Feel why the family matters more
   than the size.
2. Take one paragraph and iterate only `line-height`: 1.0, 1.4, 1.6, 2.0.
   Write down which one you can read longest. (It's almost always 1.5–1.7.)
3. Build the `--step-*` scale above and style an article with it — headings,
   body, small print — using *only* the variables.
4. Load a Google Font with `display=swap` on a slow connection (devtools
   throttling). Watch the fallback text appear first, then swap. Understand
   both `swap` and `block` by seeing them.
5. Prove `vertical-align`'s reputation: try to center a div with it, fail, then
   fix it with `display: grid; place-items: center`.

## What you know now

- The core four — family stacks, rem sizing, unitless line-height, real weights.
- The `@font-face` + `font-display: swap` pipeline and why `block` hides text.
- Why `vertical-align` doesn't center boxes, and what does.
- A modular type scale and vertical rhythm you can apply by hand.
- The readable-prose checklist.

Next: [Flexbox](06-flexbox.md) — the one-dimensional layout engine, and the
centering question that has a real answer.
