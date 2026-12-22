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

The three that matter most:

- **`%`** — relative to the parent. The workhorse: `width: 100%` on images,
  `padding: 5%` on containers.
- **`rem`** — relative to the *root* font size (the `html` element). Text,
  spacing, and anything you want to scale together. Not `em` (relative to the
  *current* element's font size — compounding surprises).
- **`vw`/`vh`** — relative to the viewport. Great for full-screen sections;
  dangerous for padding (a `5vw` side padding on a wide monitor becomes a
  canyon).

**Pixel-ratio note:** CSS pixels aren't hardware pixels. A `1px` border on a
phone with a 3× display is 3 physical pixels — which is why text is crisp and
why `devicePixelRatio` exists in JS. You don't manage this in CSS; just know
that `1px` means "one CSS pixel," universally.

**The min/max/clamp family** replaces a shocking amount of layout code:

```css
.container { width: min(90%, 720px); }        /* never wider than 720, never over 90% */
.sidebar { width: clamp(220px, 25%, 320px); } /* fluid, but bounded */
h1 { font-size: clamp(2rem, 5vw + 1rem, 4rem); }  /* fluid type — §8.3 */
```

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
rules — you're only ever adding.

**Where to put the breakpoints:** at the width where *your content* looks
crowded — not at the width of a specific phone. Check your own layout: if the
cards wrap awkwardly at 740px, break at 740px. Device widths come and go; your
content's needs don't.

A practical starting set (adjust to your content):

```css
/*  480px — big phones landscape */
/*  640px — small tablets          */
/*  768px — tablets                */
/* 1024px — small laptops          */
/* 1280px — desktops               */
/* 1536px — large monitors         */
```

**Container queries** take this further — style by the *container's* width, not
the viewport's, so a component works the same in a sidebar or full-width:

```css
.card-host { container-type: inline-size; }

@container (min-width: 400px) {
  .card { grid-template-columns: 120px 1fr; }   /* horizontal when there's room */
}
```

For component libraries and design systems, container queries are the correct
default: the component stops caring where it's mounted.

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

`clamp(min, preferred, max)` — the middle value scales with viewport until it
hits a bound. The preferred value `1.2rem + 2.5vw` is a line: small screens get
the base, wide screens approach the cap, and the slope (`2.5vw`) sets how fast it
grows. Calculate the slope from two known points, or eyeball it and tune.

Same trick for spacing:

```css
section { padding-block: clamp(3rem, 8vw, 7rem); }
```

## 8.4 Images and media that stop overflowing

```css
img, video, canvas { max-width: 100%; height: auto; }
```

That one rule prevents the oldest responsive bug: an image wider than its
container. For images that *should* fill a box without distortion:

```css
.hero-img {
  width: 100%;
  aspect-ratio: 16 / 9;    /* lock the shape */
  object-fit: cover;        /* crop to fill instead of stretching */
}
```

`object-fit` values: `cover` (crop), `contain` (letterbox), `fill` (stretch —
the old default), `none`, `scale-down`. `object-position` picks which part gets
cropped (`object-position: center 30%` keeps faces visible).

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

`loading="lazy"` defers offscreen images until scroll; `width`/`height`
reserve the space so nothing jumps while loading (the browser derives the aspect
ratio from them).

## 8.5 The mobile quirks that still bite

**`100vh` lies on phones.** Mobile browsers shrink the URL bar as you scroll,
and `vh` refers to the *large* viewport — so a `100vh` hero overflows under the
browser chrome, and the address bar hides a strip of content. The modern fixes:

```css
.hero { min-height: 100dvh; }     /* dynamic: tracks the visible viewport */
/* fallback for older browsers: */
.hero { min-height: 100vh; min-height: 100dvh; }
```

(`dvh` updates as toolbars show/hide; `svh` = smallest, `lvh` = largest. `dvh`
is what you want for "fill the screen.")

**Touch targets need size:** 44×44 CSS pixels minimum for anything tappable
(WCAG 2.5.8). A 24px icon button needs padding to get there. Also
`gap`/`margin` between adjacent targets so thumbs don't misfire.

**Hover doesn't exist on touch:** `:hover` styles can get *stuck* after a tap.
Keep essential information out of hover-only reveals ([chapter 2](02-selectors.md)),
and use `@media (hover: hover)` to gate mouse-only flourishes:

```css
.btn:hover { transform: translateY(-2px); }         /* fine everywhere */
@media (hover: hover) {
  .fancy-card:hover { box-shadow: ...; }            /* only where hovering is real */
}
```

**`env(safe-area-inset-*)`** keeps content out of notches and home-indicator
zones — critical for fixed footers:

```css
.footer {
  padding-bottom: calc(16px + env(safe-area-inset-bottom));
}
```

**Zoom and text size:** don't disable pinch-zoom (`user-scalable=no`), and size
text in `rem` so browser font preferences propagate. A page that ignores
accessibility zoom is a page some people simply cannot read.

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

Three breakpoints, one skeleton, zero JavaScript. Note what's *not* here: no
device detection, no pixel-perfect targeting of any particular phone — just
content getting the room it needs.

## 8.7 Try it

1. Take a fixed-width layout (`width: 960px`) and make it responsive the modern
   way: `min(90%, 960px)`. Then add `clamp()` to its font sizes.
2. Build the card grid from §8.2 mobile-first. Now convert it to desktop-first
   (`max-width`) and feel why mobile-first reads better.
3. Create the fluid-type staircase vs `clamp()` side by side, resize, and
   compare smoothness.
4. On a phone (or devtools' device mode), make a `100vh` splash and scroll —
   watch the address bar eat the bottom. Fix it with `dvh`.
5. Set `object-fit: cover` vs `contain` on the same image at three aspect
   ratios. Decide when each is right (hero: cover; product shot: contain).

## What you know now

- `%`, `rem`, `vw/vh/dvh` — and `min()`/`max()`/`clamp()` as media-query
  replacements.
- Mobile-first breakpoints chosen by *your content*, plus container queries for
  components.
- Fluid type and spacing with `clamp()`.
- Image discipline: `max-width`, `aspect-ratio`, `object-fit`, `srcset`,
  `loading="lazy"`.
- The mobile traps: `100vh`, touch targets, hover on touch, safe areas.

Next: [Position and stacking](09-position-and-stacking.md) — taking elements out
of flow, and the z-index rules that decide who's on top.
