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

In this chapter we work through four questions in order: how do you say "blue" in
CSS and which format should you reach for; how do you build a whole palette from
one brand color instead of guessing hex values; how do backgrounds, scrims, and
gradients stack on a single element; and how do you check that the result is
legible for people who don't see color the way you do. Expect runnable snippets,
a couple of diagrams, and honest notes about the places these properties bite.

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

Each format earns its place for a different job:

| Format | Example | Reach for it when… |
| --- | --- | --- |
| Named | `tomato`, `rebeccapurple` | One-off values, or a color you genuinely remember |
| Hex | `#ff6600` | Copying a value from a design file or another site |
| RGB | `rgb(255 102 0)` | You're animating or computing individual channels |
| HSL | `hsl(24 100% 50%)` | You're *choosing* or deriving a color by hand |
| Hex + alpha | `#ff6600cc` | You need transparency and the value is already hex |
| `oklch()` | `oklch(70% 0.15 40)` | You're building a scale of shades that must look even |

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

```css
.button      { background: hsl(24 100% 50%); }
.button:hover { background: hsl(24 100% 42%); }   /* Output: same orange, darker */
.button.muted { background: hsl(24 40% 50%); }    /* Output: dusty, same hue */
```

**Modern syntax (space-separated) is worth learning now:**
`rgb(255 102 0 / 50%)` — no commas, and alpha lives after a slash. It's shorter,
it composes (you can add `%` or `deg` units consistently across `rgb`, `hsl`,
`lab`, `oklch`…), and it's what you'll see in modern codebases. The legacy comma
forms keep working — they're part of the language now, not deprecated — so you
can mix old and new while a codebase migrates.

One trap in the named list: `transparent` is a keyword for `rgb(0 0 0 / 0)` —
fully transparent *black*. It matters for gradients, as we'll see in §4.5.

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
/* Output: four swatches that read as one family — each step feels like the
   same size jump, top to bottom. */
```

Reading `oklch(65% 0.15 250)`: lightness 65%, chroma (intensity) 0.15, hue 250° —
the same 0–360 wheel as HSL. Chroma tops out much lower than 100%; real-world
values sit between 0 and about 0.37, and anything above what the screen can
reproduce gets mapped back down by the browser.

Honest gotcha: an out-of-gamut `oklch` color — very high chroma — renders
differently across browsers because each clamps it its own way. When a color must
match exactly (a logo, a brand swatch), ship a fallback first and let newer
syntax override it:

```css
.brand { background: #2563eb; }              /* fallback everyone agrees on */
.brand { background: oklch(60% 0.18 258); }  /* browsers that understand it */
```

Later declarations win, so the cascade does the feature detection for you. `lab`
and `lch` are the older generation of the same idea; you'll meet them in older
articles, and `oklch` is what most new design systems ship.

## 4.3 Alpha — transparency that composites correctly

```css
background: rgb(0 0 0 / 0.5);   /* 50% black over whatever is behind */
```

Alpha is *compositing*, not "50% opacity on the element." The whole element —
its background, its border, its text — renders at 50% against what's behind it.
If you want the *box* faded but its children at full strength, opacity belongs on
a parent, or you use `color-mix()` to bake alpha into the color itself.

```html
<style>
  .badge      { background: rgb(0 0 0 / 0.5); color: white; }
  .badge.faded { opacity: 0.5; color: white; }
</style>
<div class="badge">Half-transparent background</div>
<div class="badge faded">Whole element at 50%</div>
<!-- Output: the first badge keeps crisp white text over a see-through black
     background. The second badge's text is also washed out — opacity hits
     everything, children included. -->
```

Two classics:

```css
.overlay { background: rgb(0 0 0 / 0.6); }       /* modal scrim */
.card:hover { border-color: rgb(0 0 0 / 0.2); }  /* softer edge */
```

Alpha follows one shape in modern space-separated syntax: channels, then `/`,
then a number or percentage — `rgb(0 0 0 / 50%)`, `hsl(0 0% 0% / 0.5)`,
`oklch(0 0 0 / 50%)`. The old `rgba()` and `hsla()` still work.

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

`cover` and `contain` are the two you'll argue about in every review. `cover`
fills the box and crops the overflow — right for a hero photo where the framing
is negotiable. `contain` fits the whole image inside and leaves letterbox bands —
right for a product shot where cropping the product is a bug. Neither is wrong;
the question is what may get cut off.

`background-position` takes keywords (`center`, `top`, `bottom right`), pairs of
percentages, and lengths (`0 -40px` for sprites). Percentages are worth a moment:
`50% 50%` aligns the *center of the image* with the *center of the container* —
that's why `0% 0%` is top-left and `100% 100%` is bottom-right.

**The shorthand resets.** `background: url(x.png)` alone *removes* any
background-color you'd set before it (it resets the longhands you didn't write —
[chapter 1, §1.7](01-what-css-actually-does.md)). Order matters:

```css
.card { background: url(x.png) no-repeat; background-color: white; }  /* ✓ */
.card { background-color: white; background: url(x.png) no-repeat; }  /* ✗ white gone */
```

The same rule applies to every longhand the shorthand covers: write the color
*after* it, or include it *in* it (`background: white url(x.png) no-repeat`).

Two more longhands worth knowing:

```css
.photo-tile {
  background: url("/thumb.jpg") center / cover no-repeat;
  background-clip: content-box;   /* paint stops at the padding edge */
}
.gradient-text {
  background: linear-gradient(90deg, gold, crimson);
  -webkit-background-clip: text;
  background-clip: text;          /* Safari still wants the -webkit- form */
  color: transparent;
}
/* Output: second element's text is filled with the gradient, no box behind it. */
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

Read a gradient as a number line from 0% to 100%:

```
gold      orange     crimson     black
|▓▓▓▓▓▓▓▓|▓▓▓▓▓▓▓▓|▓▓▓▓▓▓▓▓|▓▓▓▓▓▓▓▓|
0%       25%       50%       75%      100%

Two-value stops (gold, orange)  → smooth blend between them
Four-value stops (gold 0 25%)   → solid block, then a hard switch at 25%
Same position twice (gold 25%, orange 25%) → the classic hard edge
```

There's a version for repeating work:

```css
.ticker {
  background: repeating-linear-gradient(
    45deg, #222 0 12px, #444 12px 24px
  );
  /* Output: diagonal stripes that tile forever — 12px bands of each color,
     no image file, no seams. */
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
The scrim layer here is a flat 40% black gradient — a gradient you don't animate,
which is the cheapest possible overlay.

**The `transparent` fade gotcha.** Fading a color out with the keyword produces a
muddy middle, because `transparent` is transparent *black*:

```css
.bad { background: linear-gradient(#ff6600, transparent); }
/* Output: the orange slides toward gray on its way to invisible. */

.good { background: linear-gradient(#ff6600, rgb(255 102 0 / 0)); }
/* Output: a clean fade — the color keeps its own hue at zero alpha. */
```

Match the hue with zero alpha instead — "transparent" is a color, not an
absence.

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

A quick feel for the numbers: `#767676` on white is the classic "exactly 4.5:1"
gray — anything lighter fails for normal text. `#999999` on white sits near
2.85:1: fine for a decorative divider, not for a caption anyone has to read.

Quick sanity check without a tool: squint. If the text disappears into the
background when you squint, it fails. For real numbers, use devtools — clicking a
color swatch often shows the ratio against its background — or a dedicated
checker.

Other contrast rules that aren't about color *per se* but bite the same way:

- **Never encode meaning in color alone.** Red/green status must also say
  "Failed"/"Passed" — ~8% of men have color vision deficiency.
- **Placeholder text is not a label.** It vanishes on typing and usually fails
  contrast; keep real `<label>`s.
- **`:focus-visible` must be visible** — a 3:1 focus ring against the
  surrounding background ([chapter 2, §2.4](02-selectors.md)).

## 4.7 Building a palette that behaves

A palette is a small system, not a bag of swatches. The workflow that holds up
in production:

1. **Pick one brand hue** and commit to it. Everything else derives from it, so
   the page reads as one place instead of five.
2. **Step lightness for hierarchy.** Lighter for surfaces and hovers, darker for
   text and pressed states. Same hue, different lightness — the `oklch` scale in
   §4.2 is exactly this.
3. **Tint your neutrals.** Pure `#808080` next to a warm brand color looks dead.
   Mix 5–10% of the brand hue into every gray and the page warms up without
   changing a single "color."
4. **Add semantic colors with pairs, not singles.** Success, warning, and danger
   each need a background *and* a foreground meeting 4.5:1 against it — a green
   that works on white may fail on its own tint.
5. **Derive states with `color-mix()`** instead of hand-editing hex:

   ```css
   :root { --brand: oklch(65% 0.15 250); }
   .btn { background: var(--brand); }
   .btn:hover  { background: color-mix(in oklch, var(--brand), black 12%); }
   .btn:active { background: color-mix(in oklch, var(--brand), black 24%); }
   .btn:focus-visible { outline: 3px solid var(--brand); }
   /* Output: three states from one value — hover is 12% black mixed in,
      active 24%. Never touch a hex again to add a state. */
   ```

   `color-mix(in <space>, colorA, colorB N%)` means "mix N% of B into A," in the
   color space you name. Use `oklch` (or `lab`) as the space so the mix stays
   perceptually even; mixing in `srgb` is fine for simple darkening.

The custom properties are the delivery mechanism — one definition, consumed
everywhere — and the cascade chapter covers how they resolve at runtime. The part
that matters here: a palette you can't adjust from one place isn't a palette,
it's a pile of values.

## Where this shows up in real projects

1. **Dark mode.** The same palette inverted: flip lightness steps in `oklch`,
   keep hues, and drop scrim alpha slightly because the base is already dark.
   Palettes built on HSL/oklch make this a variable swap instead of a repaint.
2. **Hero sections with text over photos.** One element, layered background:
   image plus a 40–60% black scrim. Remove the scrim and the headline fails
   contrast the moment a bright part of the photo scrolls under it.
3. **Brand systems.** 50 shades of one hue, generated from a single `oklch`
   definition — the pattern in §4.2 is how design systems ship tokens.
4. **Charts and dashboards.** Series colors must be distinguishable *and* pass
   3:1 against the plot background; status colors must also carry text labels.
5. **Buttons and interactive states.** Hover/active/focus derived with
   `color-mix()` so nobody hand-maintains three near-identical hex values.
6. **Email and marketing images-as-CSS.** Gradient backgrounds replace image
   files for section bands and badges — smaller payload, sharp at any zoom.
7. **Loading skeletons and empty states.** Subtle gray gradients that shimmer;
   too much contrast makes them read as errors, too little fails visibility.
8. **Photo galleries.** `background-size: cover` for tiles, `contain` for
   product shots — the crop-vs-letterbox decision from §4.4, made per context.
9. **Print stylesheets.** Backgrounds don't print by default. If a printed
   page must keep its colors, `print-color-adjust: exact` is the opt-in; most of
   the time you design print to work without them.
10. **Modal overlays.** The `rgb(0 0 0 / 0.6)` scrim that separates dialog from
    page, with the dialog itself at full opacity above it.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `background-color: white` vanished | The `background` shorthand resets every longhand you didn't restate, and it ran after your color | Put the color after the shorthand, or include it inside: `background: white url(x.png)` |
| Gradient fades to a muddy gray | `transparent` is `rgb(0 0 0 / 0)` — the fade passes through black | Fade to the same color at zero alpha: `rgb(255 102 0 / 0)` |
| Hero text unreadable over the photo | Text sits on raw image pixels with no scrim | Layer `linear-gradient(rgb(0 0 0 / .5), rgb(0 0 0 / .5))` above the image in one `background` |
| Light-gray captions "look fine" but fail AA | Pastel-on-white rarely clears 4.5:1 | Check the ratio in devtools' color picker; darken until ≥ 4.5:1, or increase size to the large-text threshold |
| Hover state is invisible | Hex arithmetic is hard, so the value barely moved | Derive states in `hsl`/`oklch` or with `color-mix()` — a fixed 10–15% step reads every time |
| Parallax background janks on mobile | `background-attachment: fixed` forces expensive repaints on scroll | Drop `fixed` on touch/small screens; use transform-based parallax ([chapter 10](10-motion.md)) |
| Image cropped or letterboxed unexpectedly | You picked `cover` or `contain` for the wrong job | Cover for atmosphere, contain for the object; `object-fit` does the same for `<img>` |
| Status is "red = failed, green = passed" | Meaning carried by color alone | Add an icon and a text label — color is the redundant channel |
| An `oklch` swatch differs between browsers | Out-of-gamut chroma gets clamped differently per engine | Ship a hex fallback first, `oklch` second, and keep chroma within a sane range |
| Faded overlay also faded its text | Alpha in the color is per-layer; `opacity` fades the whole subtree | Put transparency in the background color; reserve `opacity` for when the entire element should fade |

## Practice

1. Write the same color five ways (`#f60`, `rgb(255 102 0)`, `hsl(24 100% 50%)`,
   `oklch(...)`, `orange`) and confirm they render identically. Then change
   lightness by 10% in each: which ones *look* like the same step?
2. Build a hover state by hand: a button whose background is exactly 10%
   darker, in both hex and `hsl`. Feel how much easier `hsl` is.
3. Compose a hero: photo + dark scrim + white heading on **one element** with a
   layered `background`. Remove the scrim. *Observe: the heading loses contrast
   wherever the photo is bright.*
4. Check your favorite site's palette against AA (4.5:1), find one failing
   pairing, fix it, keep the vibe. *Observe: usually one value moves a few points
   of lightness and the page still looks the same.*
5. Make a conic-gradient donut chart from data you make up, with hard stops
   (`gold 0 40%, orange 40% 100%`). *Observe: two hard stops give you four
   clean segments with no blending.*
6. Fade a color out with `transparent`, then again with the same color at
   `/ 0` alpha. *Observe: the first passes through gray, the second keeps its
   hue all the way down.*
7. Build a three-state button (rest / hover / active) from a single
   `--brand` variable using `color-mix()` in `oklch`. Then change the variable
   and watch every state move together.
8. Create a striped background with `repeating-linear-gradient` at 45°, then
   change `background-size` and `background-repeat` on it. *Observe: gradients
   are images — the sizing and repeat longhands apply to them just like a photo.*

## Questions

1. Name the four color formats from §4.1 and say which one you reach for when
   you're *choosing* a color rather than copying one.
2. What are the three channels of HSL, and their ranges?
3. Why does `linear-gradient(#ff6600, transparent)` fade toward gray, and what
   is the fix?
4. What's the difference between `background-size: cover` and `contain`?
5. What does the `background` shorthand do to a `background-color` declared
   before it, and how do you keep the color?
6. What contrast ratio must normal text meet under WCAG AA, and what's the
   large-text minimum?
7. Why is `opacity: 0.5` on a card different from `background: rgb(0 0 0 / 0.5)`
   on it?

## Answers

1. **Named, hex, rgb, hsl** — and **HSL** is the one for choosing, because
   hue/saturation/lightness map to the decisions you're actually making. `oklch`
   (§4.2) is the step up when you're generating a scale.

   ```css
   color: tomato;
   color: #ff6600;
   color: rgb(255 102 0);
   color: hsl(24 100% 50%);
   /* Output: all four render the same orange. */
   ```

2. **Hue 0–360** (angle around the color wheel), **saturation 0–100%**
   (gray↔vivid), **lightness 0–100%** (black↔white).

   ```css
   hsl(0 100% 50%)    /* pure red */
   hsl(0 100% 25%)    /* dark red — same hue, less light */
   ```

3. `transparent` is a keyword for fully transparent **black**, so the blend
   passes through gray. Fade to the same color with zero alpha instead:

   ```css
   background: linear-gradient(#ff6600, rgb(255 102 0 / 0));  /* clean fade */
   ```

4. `cover` scales up until the box is filled and crops whatever overflows;
   `contain` scales until the whole image fits and leaves letterbox bands. Cover
   for backgrounds where cropping is fine, contain when the entire image must be
   visible.

   ```css
   .hero  { background: url(a.jpg) center / cover; }        /* fills, crops */
   .thumb { background: url(p.jpg) center / contain; }      /* fits, bands */
   ```

5. The shorthand **resets** every longhand it covers that you didn't restate —
   so a color set before it is removed. Declare the color after the shorthand, or
   include it inside:

   ```css
   .card { background: url(x.png) no-repeat; background-color: white; }  /* ✓ */
   ```

6. **4.5:1** for normal text, **3:1** for large text (≥24px, or ≥19px bold) —
   and the same 3:1 applies to UI components and focus indicators.

7. Alpha is per-color: the background composites at 50% while the border and
   text stay fully opaque. `opacity` applies to the entire element *and its
   children*, so the card's text fades too. Put transparency in the color when
   only the background should be see-through.

   ```css
   .a { background: rgb(0 0 0 / 0.5); color: white; }  /* text stays crisp */
   .b { background: black; opacity: 0.5; color: white; } /* text washes out */
   ```

## What you know now

- The four color formats and when each earns its use — `hsl`/`oklch` for
  choosing, hex for shipping, modern space syntax everywhere.
- Perceptual color spaces, relative colors, and shipping `oklch` with a hex
  fallback.
- Alpha compositing, background shorthand resets, and `cover` vs `contain`.
- Gradients as layered background images with stop arithmetic — and the
  `transparent` fade trap.
- WCAG contrast numbers — and that color alone must never carry meaning.
- How to derive a palette (and its states) from one brand value with
  `color-mix()`.

Next: [Typography](05-typography.md) — the properties that make text a pleasure
to read, and the ones that seem like they should work but don't.
