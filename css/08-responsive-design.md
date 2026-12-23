---
layout: default
title: Responsive design
parent: CSS
nav_order: 8
---

# Responsive design

Responsive design is one idea with a lot of execution: **the layout should
respond to the space it's given.** Not "a separate mobile site," not "shrink
everything" — the same page, rearranging itself. This chapter covers units,
breakpoints, fluid type, images, and the mobile quirks that still surprise
people in 2026.

In this chapter we'll build that vocabulary: units that describe space,
breakpoints that change strategy, `clamp()` rules that remove entire categories
of media queries, image discipline that stops overflow and wasted bytes, and the
phone traps — `100vh`, touch targets, hover, safe areas — that make a page
*feel* broken even when the layout is technically correct. The diagrams show
what the browser is measuring, because most responsive bugs are measurement
bugs.

## 8.1 Units: the vocabulary of space

```css
/* Length units */
width: 320px;        /* device-independent pixels (roughly; see DPR below) */
width: 12rem;        /* 12 × root font size — user-scalable, inherits theme */
width: 50vw;         /* 50% of viewport width */
width: 50vh;         /* 50% of viewport height */
width: 50dvh;        /* dynamic vh — correct on mobile (see §8.5) */
width: 100%;         /* percentage of the *containing block* */
width: min(90%, 640px);  /* whichever is smaller — a whole media query in one */
width: max(320px, 90%);  /* whichever is larger */
width: clamp(320px, 90%, 640px);  /* min, ideal, max */
```

What each one is actually measuring:

```
 ┌────────────────────────── viewport ──────────────────────────┐
 │  100vw = full width ─────────────────────────────────────▶    │
 │  50vw  = half width ─────────────▶                            │
 │                                                              │
 │  100vh = full height of the LARGE viewport (toolbars counted │
 │          as hidden — see §8.5 for why this lies)             │
 │  100dvh = exactly what is visible right now, moving as       │
 │           toolbars show and hide                             │
 └──────────────────────────────────────────────────────────────┘
```

**The three that matter most.**

- **`%`** — relative to the parent. The workhorse: `width: 100%` on images,
  `padding: 5%` on containers. Width percentages always resolve; height
  percentages need a definite parent height, which is why `height: 100%` so
  often does nothing.
- **`rem`** — relative to the *root* font size (the `html` element). Text,
  spacing, anything you want to scale together. Not `em`, which is relative to
  the *current* element's font size — compounding surprises: a `2em` button
  inside a `1.5em` paragraph is 3× the paragraph's base, not 2×.
- **`vw`/`vh`** — relative to the viewport. Great for full-screen sections;
  dangerous for padding (a `5vw` side padding on a wide monitor becomes a
  canyon).

The rest of the family:

| Unit / function | Relative to | Use it for |
| --- | --- | --- |
| `px` | nothing | borders, hairlines, shadows — things that should not scale |
| `%` | the containing block | fluid widths, gutters, media queries in one line |
| `rem` | root font size | type and spacing that should follow user settings |
| `em` | the element's own font size | component-local scaling (it compounds) |
| `vw` / `vh` | viewport width / height | full-bleed sections, hero bands |
| `svh` / `lvh` / `dvh` | smallest / largest / current visible viewport | mobile full-height (§8.5) |
| `ch` | width of the `0` glyph | capping line length (`max-width: 65ch`) |
| `min()` / `max()` / `clamp()` | their arguments | bounded fluid sizing without media queries |

**Pixel-ratio note:** CSS pixels aren't hardware pixels. A `1px` border on a
phone with a 3× display is 3 physical pixels — which is why text is crisp and
why `devicePixelRatio` exists in JS. Just know that `1px` means "one CSS
pixel," universally.

**The min/max/clamp family** replaces a shocking amount of layout code:

```css
.container { width: min(90%, 720px); }        /* never wider than 720, never over 90% */
.sidebar { width: clamp(220px, 25%, 320px); } /* fluid, but bounded */
h1 { font-size: clamp(2rem, 5vw + 1rem, 4rem); }  /* fluid type — §8.3 */
```

Read `clamp(min, preferred, max)` as "as close to the preferred value as
possible, without ever leaving the min/max box." On a 360px phone the `min()`
container is 324px wide — no media query, no override later. That is the
highest-value rewrite you can make to a fixed-width layout.

## 8.2 Breakpoints: mobile-first

A breakpoint is a width where the layout changes strategy:

```css
/* Mobile-first: base styles = smallest screen */
.card-grid {
  display: grid;
  grid-template-columns: 1fr;          /* one column */
  gap: 16px;
}

/* Add columns as space allows */
@media (min-width: 600px) {
  .card-grid { grid-template-columns: repeat(2, 1fr); }
}
@media (min-width: 900px) {
  .card-grid { grid-template-columns: repeat(3, 1fr); }
}
@media (min-width: 1200px) {
  .card-grid { grid-template-columns: repeat(4, 1fr); }
}
```

**Mobile-first (`min-width`) beats desktop-first (`max-width`) for three
reasons:** phones load the simple layout first (less CSS, less to render), the
cascade reads as "add more capability," and you never have to un-apply desktop
rules — you're only ever adding. Every `max-width` block in a desktop-first
sheet is a rule you must remember to undo, and those undos pile up.

**Where to put the breakpoints:** at the width where *your content* looks
crowded — not at the width of a specific phone. If the cards wrap awkwardly at
740px, break at 740px. Device widths come and go; your content's needs don't. A
practical starting set (adjust to your content):

| Breakpoint | Typical target |
| --- | --- |
| `480px` | big phones, landscape |
| `640px` | small tablets |
| `768px` | tablets |
| `1024px` | small laptops |
| `1280px` | desktops |
| `1536px` | large monitors |

Starting points, not commandments. The honest workflow: build the
single-column version, widen the window, and stop when something looks wrong.
That wrongness *is* your breakpoint.

**Container queries** style by the *container's* width, not the viewport's, so
a component works the same in a sidebar or full-width:

```css
.card-host { container-type: inline-size; }

@container (min-width: 400px) {
  .card { grid-template-columns: 120px 1fr; }   /* horizontal when there's room */
}
```

For component libraries, container queries are the correct default: the
component stops caring where it's mounted. A card that needs 400px needs 400px
— whether the window is 400px wide or 2000px wide with the card in a 400px
column. `@container` queries the nearest ancestor with `container-type` set,
not the viewport.

## 8.3 Fluid type with `clamp()`

Fixed font sizes + breakpoints = the classic jumpy staircase:

```css
/* The staircase (works, but jumpy) */
h1 { font-size: 2rem; }
@media (min-width: 768px) { h1 { font-size: 3rem; } }
@media (min-width: 1200px) { h1 { font-size: 4rem; } }

/* The fluid version — smooth at every width */
h1 { font-size: clamp(2rem, 1.2rem + 2.5vw, 4rem); }
```

```
staircase                          clamp()
4rem ┤        ┌──────            4rem ┤                   __────
     │        │                          │              ───
3rem ┤   ┌────┘                    3rem ┤          ────
     │   │                              │     ────
2rem ─┘   │                        2rem ─────
     └────┴────┴─────▶              └────┴────┴─────▶
       768  1200  width              512  1792   width
   values jump at each query      value changes at every pixel
```

`clamp(min, preferred, max)` — the middle value scales with viewport until it
hits a bound. The preferred value `1.2rem + 2.5vw` is a line: small screens get
the base, wide screens approach the cap, and the slope (`2.5vw`) sets how fast
it grows. Calculate the slope from two known points, or eyeball it and tune.

Working the math on a 16px root, the example crosses `2rem` at a 512px viewport
(`1.2rem + 2.5vw = 2rem → vw = 0.8rem → 32rem`) and reaches `4rem` at 1792px.
Between those widths the heading grows smoothly; outside them the bounds hold.
Want the ramp to start later? Adjust the `1.2rem` intercept rather than
fighting the slope.

Two habits worth forming:

- **Keep the min and max in `rem`.** The `vw` term doesn't respond when a user
  raises their browser's default font size, but the bounds do — so someone with
  large-text settings still gets your floor and ceiling in real terms.
- **Slope in `vw`, intercept in `rem`.** `2.5vw` alone would be zero on a tiny
  screen; `1.2rem + 2.5vw` guarantees a sane base before any viewport term
  counts.

Same trick for spacing:

```css
section { padding-block: clamp(3rem, 8vw, 7rem); }
/* Output: 3rem of breathing room on a phone, up to 7rem on a wide desktop,
   every value in between reachable with no media query */
```

## 8.4 Images and media that stop overflowing

```css
img, video, canvas { max-width: 100%; height: auto; }
```

That one rule prevents the oldest responsive bug: an image wider than its
container. `height: auto` matters as much as `max-width` — without it, the
browser keeps the intrinsic height while the width shrinks, and every photo
comes out squashed.

For images that *should* fill a box without distortion:

```css
.hero-img {
  width: 100%;
  aspect-ratio: 16 / 9;    /* lock the shape */
  object-fit: cover;        /* crop to fill instead of stretching */
}
```

**`object-fit` values** — what happens to the image inside the box:

| Value | Behavior | Reach for it when |
| --- | --- | --- |
| `fill` | stretches to the box, ignoring aspect ratio | you want the old default; rarely a good idea |
| `cover` | scales to cover, crops the overflow | heroes, avatars, backgrounds — shape matters more than pixels |
| `contain` | scales to fit, letterboxes the rest | product shots, logos, anything whose edges must be visible |
| `none` | renders at intrinsic size, may overflow | you want the image untouched and will handle the rest |
| `scale-down` | the smaller of `none` and `contain` | small images shouldn't blow up, big ones should fit |

`object-position` picks which part gets cropped (`object-position: center 30%`
keeps faces visible). Rule of thumb: a face or a product silhouette goes in
`cover` with a tuned position; anything where cropping hides information goes
in `contain`.

**Serving the right bytes:** `srcset` + `sizes` let the browser pick a file
matched to the display size and pixel density:

```html
<img
  src="photo-800.jpg"
  srcset="photo-400.jpg 400w, photo-800.jpg 800w, photo-1600.jpg 1600w"
  sizes="(max-width: 600px) 100vw, 800px"
  alt="A fox in the snow"
  loading="lazy"
  width="800" height="600"
/>
```

Anatomy of that markup:

| Part | Example | What it tells the browser |
| --- | --- | --- |
| `srcset` candidate | `photo-800.jpg 800w` | this file exists, and it is 800 CSS px wide |
| `w` descriptor | `800w` | the intrinsic width — compared against `sizes` |
| `sizes` conditional clause | `(max-width: 600px) 100vw` | below a 600px viewport, this image is displayed full-bleed |
| `sizes` fallback | `800px` | otherwise it is displayed 800 CSS px wide |
| `src` | `photo-800.jpg` | what to use if `srcset`/`sizes` aren't understood |

The browser's arithmetic: take the display size from `sizes`, multiply by
`devicePixelRatio`, choose the smallest candidate at least that wide. On a
375px phone at 3× density, `100vw` → 375 × 3 = 1125 device px → it picks
`photo-1600.jpg`. On a 1400px desktop at 1×, the fallback `800px` × 1 → it
picks `photo-800.jpg`. Same markup, right bytes both times.

`loading="lazy"` defers offscreen images until scroll; `width`/`height`
reserve the space so nothing jumps while loading (the browser derives the aspect
ratio from them). Keep both: the first saves bandwidth, the second saves your
layout-shift score.

## 8.5 The mobile quirks that still bite

**`100vh` lies on phones.** Mobile browsers shrink the URL bar as you scroll,
and `vh` refers to the *large* viewport — so a `100vh` hero overflows under the
browser chrome, and the address bar hides a strip of content.

```
   ┌──────────────────────────────────┐
   │  URL bar / toolbars (visible     │  counted by lvh
   │  at the top of the page)         │  ignored by svh
   ├──────────────────────────────────┤ ─ ─ ─ ─ ─ ─ ─ ─
   │                                  │
   │         page content             │  svh = this smaller box
   │                                  │  (toolbars shown)
   │                                  │
   ├──────────────────────────────────┤
   │  home indicator / bottom bar     │  lvh = the whole outer box
   └──────────────────────────────────┘  dvh = whichever is true right now
```

The modern fixes:

```css
.hero { min-height: 100dvh; }     /* dynamic: tracks the visible viewport */
/* fallback for older browsers: */
.hero { min-height: 100vh; min-height: 100dvh; }
```

`dvh` updates as toolbars show and hide; `svh` = smallest, `lvh` = largest.
`dvh` is what you want for "fill the screen." The two-line version is the
honest pattern: the first declaration reaches browsers that predate `dvh`, the
second overwrites it where `dvh` is understood.

**Touch targets need size.** WCAG 2.5.8 sets the floor at **24×24 CSS pixels**
for anything tappable; 44×44 is the *enhanced* guideline (2.5.5) and what
Apple's HIG asks for, and it's the number to aim at. A 24px icon button needs
padding to get there. Mind the `gap` between adjacent targets too — two
correctly sized buttons 4px apart are effectively one ambiguous target.

```css
.icon-btn {
  min-width: 44px;
  min-height: 44px;
  display: inline-grid;
  place-items: center;
}
.toolbar { gap: 8px; }   /* Output: each tap lands on exactly one control */
```

**Hover doesn't exist on touch:** `:hover` styles can get *stuck* after a tap.
Keep essential information out of hover-only reveals ([chapter 2](02-selectors.md)),
and gate mouse-only flourishes:

```css
.btn:hover { transform: translateY(-2px); }         /* fine everywhere */
@media (hover: hover) {
  .fancy-card:hover { box-shadow: 0 8px 24px rgb(0 0 0 / 0.18); }
  /* Output: shadow appears only where a real pointer can hover —
     on a phone the cards stay flat instead of sticking after a tap */
}
```

**`env(safe-area-inset-*)`** keeps content out of notches and home-indicator
zones — critical for fixed footers:

```css
.footer {
  padding-bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  /* Output: 16px everywhere; on a notched phone, extra room for the
     home indicator so the last link isn't under the gesture bar */
}
```

**Forms trigger auto-zoom on iOS.** Safari zooms into any input under 16px the
moment it's focused:

```css
input, select, textarea { font-size: 16px; }
/* Output: focusing a field on an iPhone no longer jumps the viewport */
```

**Zoom and text size:** don't disable pinch-zoom (`user-scalable=no`), and size
text in `rem` so browser font preferences propagate. A page that ignores
accessibility zoom is a page some people simply cannot read:

```html
<meta name="viewport" content="width=device-width, initial-scale=1" />
<!-- Output: pinch zoom stays enabled, layout starts at device width -->
```

## 8.6 A responsive page, end to end

```css
/* base: phone */
.layout {
  display: grid;
  grid-template-areas:
    "header"
    "main"
    "footer";
  gap: 16px;
  padding-inline: clamp(1rem, 4vw, 2rem);
}
.header { grid-area: header; }
.main { grid-area: main; }
.footer { grid-area: footer; }

/* tablet and up: sidebar appears */
@media (min-width: 768px) {
  .layout {
    grid-template-areas:
      "header header"
      "sidebar main"
      "footer footer";
    grid-template-columns: 220px 1fr;
  }
}

/* desktop: extra column */
@media (min-width: 1100px) {
  .layout {
    grid-template-areas:
      "header header header"
      "sidebar main aside"
      "footer footer footer";
    grid-template-columns: 220px 1fr 260px;
  }
}
```

Three breakpoints, one skeleton, zero JavaScript. The reflow itself:

```
   phone (<768px)          tablet (≥768px)         desktop (≥1100px)
┌───────────────┐      ┌────────┬─────────┐     ┌────────┬───────┬───────┐
│    header     │      │ header │ header  │     │ header │       │       │
├───────────────┤      ├────────┼─────────┤     ├────────┤       │       │
│               │      │sidebar │         │     │sidebar │ main  │ aside │
│     main      │      │        │  main   │     │        │       │       │
│               │      │        │         │     │        │       │       │
├───────────────┤      ├────────┴─────────┤     ├────────┴───────┴───────┤
│    footer     │      │      footer      │     │        footer         │
└───────────────┘      └──────────────────┘     └───────────────────────┘
 one column              220px │ 1fr            220px │ 1fr │ 260px
```

Note what's *not* here: no device detection, no pixel-perfect targeting of any
particular phone — just content getting the room it needs. The areas strings
use the `grid-template-areas` machinery from [chapter 7](07-grid.md), so the
responsive story of this page is literally three pictures of the same layout.

## Where this shows up in real projects

1. **Marketing landing pages.** A hero heading in `clamp(2.5rem, 6vw, 5rem)`
   and section padding in `clamp(3rem, 8vw, 7rem)` — no font-size media queries
   at all.
2. **Documentation sites like this one.** A table of contents that collapses
   below the reading width, prose capped at `65ch`, and `rem` text so readers'
   browser font settings work.
3. **Dashboards with collapsible sidebars.** The `grid-template-areas` skeleton
   from §8.6: sidebar visible at 768px and up, stacked below it, with a toolbar
   that goes icon-only at the same breakpoint.
4. **Product grids in e-commerce.** `repeat(auto-fill, minmax(220px, 1fr))` for
   column count, `object-fit: contain` so nothing is cropped, and `srcset` so a
   phone doesn't download 1600px shots.
5. **Image-heavy news and gallery sites.** `loading="lazy"` below the fold,
   `aspect-ratio` boxes reserving space so headlines don't jump, and
   `object-position` tuned to keep faces in frame.
6. **Video players and embedded media.** `aspect-ratio: 16 / 9` containers that
   never collapse before metadata loads, plus safe-area padding so the play bar
   clears the home indicator.
7. **Full-screen takeovers and modals.** `min-height: 100dvh` for the sheet,
   safe-area padding at the bottom, and buttons padded to 44px — three lines
   from §8.5 that separate "works" from "works on a phone."
8. **Component libraries.** Container queries instead of viewport queries, so a
   card behaves identically in a sidebar, a modal, and a full-width panel.
9. **Signup and checkout forms.** Inputs at `font-size: 16px` to defeat iOS
   auto-zoom, one-column fields on phones via `min-width` breakpoints, and
   error text sized in `rem` for readers who zoom.
10. **Sticky headers and footers.** Sized with `dvh` rather than `vh`, so the
    browser's chrome stops eating a strip of your layout, and padded with
    `env(safe-area-inset-*)` so nothing hides under the home indicator.

## Common mistakes

| Symptom | Why | Fix |
| --- | --- | --- |
| A `100vh` hero overflows; the address bar hides the last line | `vh` measures the *large* viewport — toolbars counted as hidden | `min-height: 100vh; min-height: 100dvh;` (§8.5) |
| Breakpoints are "375, 768, 1024 because iPhone" and the layout breaks between them | You targeted devices, not content — device widths come and go | Widen the window until *your* content looks wrong; break there |
| An image overflows its container on narrow screens | The intrinsic width wins over the layout | `max-width: 100%; height: auto` on `img, video, canvas` |
| Photos look stretched or squashed | `object-fit: fill` (the default) ignores aspect ratio | `aspect-ratio` on the box plus `cover` or `contain` |
| The page jumps as images load | No space was reserved for them | Add `width`/`height` attributes; the browser derives the ratio |
| A phone downloads a 1600px image for a 375px slot | Single `src`, no candidates | `srcset` with `w` descriptors plus a `sizes` describing real display widths |
| Hovered cards stay shadowed after a tap | Touch has no hover exit — the style sticks | Gate flourishes with `@media (hover: hover)`; keep info out of hover |
| Icon buttons are easy to miss with a thumb | 24px targets, or targets with no gap | Pad to 44×44 and separate neighbors by `gap` |
| Fixed footer content sits under the home indicator | The notch/home-bar zones are outside your layout | `padding-bottom: calc(… + env(safe-area-inset-bottom, 0px))` |
| iOS zooms into every form field on focus | Safari auto-zooms inputs under 16px | `input, select, textarea { font-size: 16px; }` |

## Practice

1. Take a fixed-width layout (`width: 960px`) and make it responsive the modern
   way: `min(90%, 960px)`. Confirm it never overflows at 360px and never grows
   past 960px on a wide monitor. Then add `clamp()` to its font sizes.
2. Build the card grid from §8.2 mobile-first. Now convert it to desktop-first
   (`max-width`) and count how many rules you had to write twice — that count is
   why mobile-first reads better.
3. Create the fluid-type staircase vs `clamp()` side by side, resize slowly,
   and compare smoothness. Then work the slope math: make your `clamp()` hit
   `2rem` at 480px and `4rem` at 1440px.
4. On a phone (or devtools' device mode), make a `100vh` splash and scroll —
   watch the address bar eat the bottom. Fix it with `dvh` and confirm the
   footer is reachable with the toolbars visible.
5. Set `object-fit: cover` vs `contain` on the same image at three aspect ratios
   (16/9, 1/1, 4/5). Decide when each is right — hero: cover; product shot:
   contain — and note where `object-position: center 30%` helps.
6. Add three candidates to a `srcset` with a realistic `sizes`, open the
   Network panel in device mode, and switch between a 375px/3× phone and a
   desktop. You should see a *different file* downloaded for each — that's
   `sizes` × pixel ratio working.
7. Wrap a card in `container-type: inline-size`, then render it once at 300px
   inside a sidebar and once at 900px in the main column. Both should switch
   layout at the container's own 400px, no matter how wide the window is.
8. Audit one real page for §8.5: find an icon button under 44px and pad it,
   find a hover-only tooltip and gate it with `(hover: hover)`, and give a
   fixed footer safe-area padding. Each change should be visible in device
   mode.

## Questions

1. What is the difference between `vh` and `dvh`, and which one correctly fills
   the screen on a phone with collapsible toolbars?
2. Give three reasons mobile-first (`min-width`) beats desktop-first
   (`max-width`).
3. What determines where a breakpoint should go? What is wrong with picking
   widths straight from a device list?
4. For `font-size: clamp(2rem, 1.2rem + 2.5vw, 4rem)` on a 16px root, at which
   viewport widths does the value hit the `2rem` floor and the `4rem` cap? How
   did you get those numbers?
5. What does `srcset` describe, what does `sizes` describe, and what does the
   browser compute from them?
6. Contrast `object-fit: cover` with `object-fit: contain`. Give one situation
   where each is the right choice.
7. Name two mobile traps from §8.5, their symptoms, and their fixes.

## Answers

1. **`vh` is fixed to the large viewport; `dvh` tracks what's visible.** On a
   phone, `100vh` includes the URL bar area even while the bar is showing, so
   content at the bottom sits behind browser chrome. `dvh` changes as toolbars
   show and hide, so it always equals the space you can actually see. (`svh` is
   the smallest state, `lvh` the largest.)

    ```css
    .hero { min-height: 100vh; min-height: 100dvh; }
    /* Output: older browsers keep 100vh; modern ones overwrite it with 100dvh.
       On a phone, the footer stays visible with the URL bar shown. */
    ```

2. **Three reasons.** (a) Phones request and render the simplest layout first —
   less CSS, less work; (b) the cascade reads forward as "add capability as
   space allows"; (c) you never write an undo — every media query only adds,
   whereas every `max-width` block is a desktop rule you must remember to
   reverse on smaller screens.

    ```css
    /* mobile-first: one rule to add */
    .nav { display: block; }
    @media (min-width: 768px) { .nav { display: flex; } }

    /* desktop-first: two rules, one of them an undo */
    .nav { display: flex; }
    @media (max-width: 767px) { .nav { display: block; } }
    ```

3. **Content decides, not devices.** A breakpoint belongs where *your* layout
   starts to look crowded — cards wrapping into awkward thirds, a headline
   breaking mid-word, a table scrolling for no reason. Device lists go stale
   within a year (and there are far more viewport widths than six); your
   content's needs don't change. Build single-column, widen the window, and
   mark the first width where something looks wrong.

    ```css
    /* Found by widening MY layout: it gets ugly at 740px */
    @media (min-width: 740px) { .cards { grid-template-columns: repeat(2, 1fr); } }
    ```

4. **512px and 1792px.** Set the preferred expression equal to each bound and
   solve, with `1vw = viewport / 100` and a 16px root: `1.2rem + 2.5vw = 2rem`
   → `2.5vw = 0.8rem` → `vw = 0.32rem` → viewport = `32rem` = 512px. For the
   cap: `1.2rem + 2.5vw = 4rem` → `vw = 1.12rem` → `1792px`. Between those
   widths the heading grows linearly; outside them the bounds hold.

    ```css
    h1 { font-size: clamp(2rem, 1.2rem + 2.5vw, 4rem); }
    /* Output: 360px viewport → 2rem (floor)
               900px viewport → 2.61rem (mid-ramp)
              2000px viewport → 4rem (cap) */
    ```

5. **`srcset` lists the candidate files and their intrinsic widths; `sizes`
   describes where the image will be placed in the layout.** The browser takes
   the display width from `sizes`, multiplies it by `devicePixelRatio`, and
   picks the smallest candidate at least that wide. `sizes` clauses are
   media-query-like (`(max-width: 600px) 100vw`) with a bare-width fallback at
   the end.

    ```html
    <img src="photo-800.jpg"
         srcset="photo-400.jpg 400w, photo-800.jpg 800w, photo-1600.jpg 1600w"
         sizes="(max-width: 600px) 100vw, 800px" alt="A fox in the snow" />
    <!-- 375px phone at 3×: 100vw = 375 → ×3 = 1125 → picks 1600w
         1400px desktop at 1×: fallback 800 → ×1 = 800 → picks 800w -->
    ```

6. **`cover` fills the box and crops; `contain` fits the box and letterboxes.**
   `cover` scales until both dimensions are covered, then cuts whatever sticks
   out — right for heroes, avatars, and backgrounds where the box shape matters
   and the edges are expendable. `contain` scales until the whole image fits —
   right for product shots, logos, and diagrams where a cropped edge hides
   information. Use `object-position` with `cover` to control *what* gets cut.

    ```css
    .avatar  { width: 64px; aspect-ratio: 1; object-fit: cover;
               object-position: center 25%; }   /* Output: face stays in frame */
    .product { width: 100%; aspect-ratio: 4 / 3; object-fit: contain;
               background: #f8fafc; }           /* Output: whole item, letterboxed */
    ```

7. **Two traps, symptoms, fixes.** (a) `100vh` on a hero: a strip of content
   hides behind the address bar → `min-height: 100vh; min-height: 100dvh`.
   (b) Hover on touch: a card keeps its `:hover` shadow stuck after a tap, and
   hover-only content is unreachable → keep essential information out of hover
   and gate flourishes with `@media (hover: hover)`. (Bonus: undersized targets
   → pad to 44px and add `gap`; fixed footer under the home bar →
   `env(safe-area-inset-bottom, 0px)`; iOS input zoom → `font-size: 16px`.)

    ```css
    .hero { min-height: 100vh; min-height: 100dvh; }

    @media (hover: hover) {
      .card:hover { box-shadow: 0 8px 24px rgb(0 0 0 / 0.18); }
    }
    .icon-btn { min-width: 44px; min-height: 44px; }
    input, select, textarea { font-size: 16px; }
    ```

## What you know now

- `%`, `rem`, `vw/vh/dvh` — and `min()`/`max()`/`clamp()` as media-query
  replacements.
- Mobile-first breakpoints chosen by *your content*, plus container queries for
  components.
- Fluid type and spacing with `clamp()`, including how to compute the slope
  from two known widths.
- Image discipline: `max-width`, `aspect-ratio`, `object-fit`, `srcset`,
  `sizes`, `loading="lazy"`.
- The mobile traps: `100vh` vs `dvh`, touch targets, hover on touch, safe
  areas, iOS input zoom, and never disabling pinch-zoom.

Next: [Position and stacking](09-position-and-stacking.md) — taking elements out
of flow, and the z-index rules that decide who's on top.
