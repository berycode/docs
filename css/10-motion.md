---
layout: default
title: Motion
parent: CSS
nav_order: 10
---

# Motion

Animation on the web has a bad reputation because most of it is bad: jerky,
slow, or on properties that force the browser to re-layout every frame. Done
right, motion is the cheapest kind of polish — it explains state changes, guides
the eye, and makes an interface feel alive. This chapter covers transitions,
keyframes, and the performance rule that separates smooth from janky.

## 10.1 Transitions — change, but gradually

A transition says: *when this property changes, animate between the old and new
value over a duration*:

```css
.button {
  background: gold;
  transition: background 150ms ease;
}
.button:hover {
  background: orange;
}
```

The shorthand pieces:

```css
transition: background-color 200ms ease-out 50ms;
/*            property          duration easing delay */
transition: all 200ms ease;        /* all — usable, but sloppy; prefer names */
transition: none;                  /* kill transitions */
```

**The properties worth transitioning** (the ones the browser can animate
without re-laying-out the page):

- `transform` — translate, rotate, scale
- `opacity`
- `color`, `background-color`, `border-color`, `fill`, `stroke`
- `box-shadow`, `filter`

**The properties to avoid:** `width`, `height`, `top`/`left`, `margin`,
`padding` — every frame changes the layout, which re-runs layout for affected
elements and repaints. That's the jank. The `transform`/`opacity`-only rule is
the single biggest performance guideline in CSS motion:

> **Animate `transform` and `opacity`. Everything else is a layout tax.**

Hover states should be quick — 100–200ms. Under 100ms feels instant-but-smooth;
over 300ms feels sluggish for a hover. **Easing** matters as much as duration:

| Easing | Feel |
| --- | --- |
| `ease` (default) | gentle in and out |
| `ease-in` | starts slow — things leaving |
| `ease-out` | ends slow — things arriving (the most natural for entrances) |
| `ease-in-out` | symmetric — things moving between two states |
| `linear` | constant — good for spinners, bad for entrances |
| `cubic-bezier(.2,.9,.3,1)` | custom — the "snappy spring-ish" feel |

```
value ▲
      │            ╭──── ease-out: arrives gently
      │          ╱
      │        ╱   ───────── linear
      │      ╱  ╱
      │    ╱  ╱   ease-in: leaves slowly
      │  ╱  ╱
      │╱  ╱
      └──────────────► time
```

**Only transition what you mean to:** `transition: background 200ms` won't
animate the `transform` you also change on hover — add it:
`transition: background 200ms, transform 200ms;`.

**`:hover` + `transition` needs a matching exit.** The transition applies to the
*element*, so both directions animate automatically — but if you remove the
element from the DOM instead of changing a state, there's no exit animation.
Prefer toggling a class or attribute ([chapter 2, §2.7](02-selectors.md)).

## 10.2 Transforms — move without moving boxes

```css
.card:hover {
  transform: translateY(-4px);      /* lift — layout untouched */
}
.icon { transform: rotate(45deg); }  /* deg, not turn */
.logo { transform: scale(1.05); }   /* 1 = 100% */
.badge { transform: translateX(-50%); } /* % of the ELEMENT's own size */
```

Combine them in one declaration — **order matters** (transform functions apply
right-to-left, like matrix multiplication):

```css
transform: translateX(-50%) rotate(10deg);   /* rotate first, then shift */
```

`transform-origin` picks the pivot (`center` default, `top left`, `50% 0`):

```css
.door { transform-origin: left center; transform: rotateY(30deg); } /* opens like a door */
```

Percentages in `translate` are relative to the element's own box — that's why
`left: 50%; transform: translateX(-50%)` is the classic centering idiom
([chapter 6](06-flexbox.md) has better ones, but you'll meet this everywhere).

`transform` also creates a stacking context ([chapter 9](09-position-and-stacking.md))
— worth remembering when transforms start "breaking" z-index.

## 10.3 Keyframe animations — multi-step, self-running

Transitions need a trigger. Animations run on their own:

```css
@keyframes spin {
  to { transform: rotate(360deg); }
}

.spinner {
  animation: spin 800ms linear infinite;
}

/* with from/to percentages */
@keysframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}
.badge { animation: pulse 1.6s ease-in-out infinite; }
```

The shorthand: `animation: name duration timing-function delay iteration-count
direction fill-mode`. Most-used form:

```css
animation: fade-in 300ms ease-out both;
/*          `both` = apply the 0% state during the delay, keep the end state after */
```

Keyframe rules of thumb:

- **`to { ... }` alone is enough** when the start = the element's normal state.
- **`animation-fill-mode: both`** prevents the flash-of-unstyled-start during
  `delay`, and prevents snapping back at the end.
- **Entrance animations** should be short (200–400ms) and usually `ease-out`.
- **`infinite` on decorative animations only** — and see §10.5 for the people
  who need them stopped.

### Staggered entrances (no JS)

```css
.item {
  opacity: 0;
  animation: fade-in 400ms ease-out forwards;   /* forwards: keep end state */
}
.item:nth-child(1) { animation-delay: 0ms; }
.item:nth-child(2) { animation-delay: 60ms; }
.item:nth-child(3) { animation-delay: 120ms; }
.item:nth-child(4) { animation-delay: 180ms; }
```

Sixty-millisecond steps read as a cascade; over ~100ms per step the list starts
to feel slow.

## 10.4 Performance: the main thread vs the compositor

The browser's rendering pipeline ([chapter 1, §1.5](01-what-css-actually-does.md))
re-runs **layout** when geometry changes. Animating `width` or `top` triggers
layout + paint every frame — dozens of times a second, on the main thread, where
your JavaScript also lives. That's jank.

`transform` and `opacity` are handled by the **compositor**: the GPU moves
already-painted layers without touching layout or paint. Sixty frames per second
with room to spare.

```css
/* janky: layout every frame */
.panel { transition: top 300ms ease; }
.panel.open { top: 0; }

/* smooth: compositor only */
.panel { transition: transform 300ms ease; }
.panel.open { transform: translateY(0); }
```

Also:

- **`will-change: transform`** hints that a transform is coming — it promotes
  the element to its own layer *before* the animation. Use it only on elements
  that are *about to* animate; leaving it on everything creates dozens of layers
  and wastes GPU memory. Remove it after (or let the browser manage it).
- **`filter`** animates on the compositor in modern browsers but creates a
  layer and can trigger re-rasterization of large areas — fine for small
  elements, costly full-screen.
- **Measure before optimizing.** Devtools' Performance panel shows "long
  frames"; the Layers panel shows layer promotion. If a 60fps animation isn't
  dropping frames, don't touch it.

## 10.5 Motion for everyone: `prefers-reduced-motion`

Some people get genuinely ill from vestibular motion — spinning, parallax,
large translations. The OS exposes a setting, and CSS can respect it:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

That blunt version (used by many design systems) collapses all animation to
near-zero — every transition lands instantly, every animation plays once and
stops. It's the right default for *utility* motion.

For *expressive* motion (a hero animation that's part of the design), do better
than collapsing it: offer a static composition instead.

```css
@media (prefers-reduced-motion: reduce) {
  .hero-visual { animation: none; }        /* show the resting state */
  .parallax { transform: none !important; }
}
```

**The principle:** motion should *enhance* understanding, never be required for
it. If your animation is the only way the user knows something happened, the
information needs a non-motion channel too (a status text, a color, an icon).

## 10.6 Practical recipes

**A modal that scales in:**

```css
.modal-card {
  opacity: 0;
  transform: scale(0.96) translateY(8px);
  transition: opacity 200ms ease-out, transform 200ms ease-out;
}
.modal[data-open="true"] .modal-card {
  opacity: 1;
  transform: none;
}
```

**The chevron that rotates when a disclosure opens:**

```css
.chevron { transition: transform 200ms ease; }
[data-open="true"] .chevron { transform: rotate(180deg); }
```

**Underline that grows from the center:**

```css
.link {
  position: relative;
}
.link::after {
  content: "";
  position: absolute;
  left: 0; right: 0; bottom: -4px;
  height: 2px;
  background: currentColor;
  transform: scaleX(0);
  transition: transform 180ms ease-out;
}
.link:hover::after { transform: scaleX(1); }
```

(`transform-origin: center` is the default — the underline grows from the
middle outward. Set `transform-origin: left` for a left-to-right wipe.)

**Skeleton shimmer (loading state):**

```css
.skeleton {
  background: linear-gradient(90deg, #eee 25%, #f8f8f8 50%, #eee 75%);
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
@keyframes shimmer {
  to { background-position: -200% 0; }
}
```

## 10.7 Try it

1. Animate a card's hover with `top`/`left` first, then with `transform`.
   Open the Performance panel and compare frame timings.
2. Build the staggered list entrance with `animation-delay` and `:nth-child`.
   Tune the step size: 30ms, 60ms, 120ms — write down which feels best.
3. Write a 200ms modal transition with `cubic-bezier(.2,.9,.3,1)` and compare
   it against `ease` and `linear`. Feel why easing is half the design.
4. Toggle your OS's "reduce motion" setting (macOS: Accessibility → Display;
   Windows: Settings → Accessibility → Visual effects → Animation effects) and
   visit your favorite animated site. Note what they did about it.
5. Make the underline-from-center link, then break it by removing
   `position: relative` from the parent — see where the underline goes.

## What you know now

- The `transition` anatomy, which properties to animate, and easing as design.
- `transform` mechanics — order, origins, and why transforms don't cause layout.
- `@keyframes` animations, fill modes, and staggered entrances.
- The performance rule: **`transform` + `opacity` on the compositor**, everything
  else pays the layout tax.
- `prefers-reduced-motion` — and the principle that motion must never be the
  only channel.

Next: [Custom properties](11-custom-properties.md) — CSS variables, theming,
and the design-token pattern.
