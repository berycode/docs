---
layout: default
title: Motion
parent: CSS
nav_order: 10
---

# Motion

Animation on the web has a bad reputation because most of it is bad: jerky,
slow, or on properties that force the browser to re-layout every frame. Done
right, motion is the cheapest kind of polish — it explains state changes,
guides the eye, and makes an interface feel alive.

In this chapter we build that skill in layers. First `transition` for the
one-step changes a user triggers, then `transform` for movement that never
touches layout, then `@keyframes` for multi-step animations that run on their
own. After that comes the rule that separates smooth from janky — the pipeline
picture that makes the rule obvious instead of arbitrary — and finally the
accessibility setting every animated interface has to respect.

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
/* Output: hovering the button fades gold → orange over 150ms, and back out again */
```

Note what is *not* there: no JavaScript, no keyframes, no trigger function. The
trigger is the style change itself — hover, a class toggle, an attribute
change, anything that makes the computed value differ. The transition lives on
the element, so it applies in both directions automatically.

**The shorthand pieces:**

```css
transition: background-color 200ms ease-out 50ms;
/*            property          duration easing delay */
transition: all 200ms ease;        /* all — usable, but sloppy; prefer names */
transition: none;                  /* kill transitions */
```

Four slots, in order: property, duration, easing, delay. You can also set them
individually as `transition-property`, `transition-duration`, and so on, and
list several transitions comma-separated (see the "only transition what you
mean" point below). `all` works, but it means any property you later add to
the hover state starts animating without you deciding it should.

**The properties worth transitioning** split into two honest tiers. The first
tier never touches layout, so the browser can often hand it straight to the
compositor:

- `transform` — translate, rotate, scale
- `opacity`

The second tier triggers a repaint but not a re-layout, which is still far
cheaper than layout:

- `color`, `background-color`, `border-color`, `fill`, `stroke`
- `box-shadow`, `filter`

**The properties to avoid:** `width`, `height`, `top`/`left`, `margin`,
`padding`, `border-width` — every frame changes geometry, which re-runs layout
for the affected elements and then repaints them. That's the jank.

| Property | What each frame costs |
| --- | --- |
| `transform`, `opacity` | Composite only — GPU moves an already-painted layer |
| `color`, `background-color`, `border-color`, `box-shadow` | Paint only — no layout, main-thread repaint |
| `width`, `height`, `margin`, `padding` | Layout + paint — geometry changed, everything reflows |
| `top`, `left`, `right`, `bottom` | Layout + paint — and siblings move too |

The `transform`/`opacity`-only rule is the single biggest performance
guideline in CSS motion:

> **Animate `transform` and `opacity`. Everything else is a layout tax.**

Hover states should be quick — 100–200ms. Under 100ms feels instant-but-smooth;
over 300ms feels sluggish for a hover. **Easing** matters as much as duration,
because the curve is what makes motion read as physical rather than mechanical:

| Easing | Feel |
| --- | --- |
| `ease` (default) | gentle in and out |
| `ease-in` | starts slow — things leaving |
| `ease-out` | ends slow — things arriving (the most natural for entrances) |
| `ease-in-out` | symmetric — things moving between two states |
| `linear` | constant — good for spinners, bad for entrances |
| `steps(6, end)` | chunky — sprite sheets, counters, stop-motion feel |
| `cubic-bezier(.2,.9,.3,1)` | custom — the "snappy spring-ish" feel |

`cubic-bezier(x1, y1, x2, y2)` plots a curve between two control points, so
you can hand-tune a feel that no keyword covers. There is also `linear()`,
which builds a curve from an explicit list of points.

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

Read that diagram as "how far along the value is at a given moment". `linear`
is a straight line — constant speed, which looks mechanical for a box appearing
and natural for a spinner going round. `ease-out` covers most of the distance
early and settles gently: things arriving.

**Only transition what you mean to:** `transition: background 200ms` won't
animate the `transform` you also change on hover — add it:
`transition: background 200ms, transform 200ms;`. Each comma-separated entry
gets its own duration and easing, so a fast color change with a slower lift is
one line:

```css
.card {
  transition: background-color 120ms ease, transform 240ms ease-out;
}
```

**`:hover` + `transition` needs a matching exit.** The transition applies to
the *element*, so both directions animate automatically — but if you remove
the element from the DOM instead of changing a state, there's no exit
animation. Prefer toggling a class or attribute ([chapter 2, §2.7](02-selectors.md)).

**Elements that appear from nothing.** A transition needs a starting value to
animate *from*. When an element goes from `display: none` to visible, there is
no previous computed style, so it just appears. Modern CSS fixes this in two
parts: `@starting-style` supplies the initial state, and
`transition-behavior: allow-discrete` lets non-interpolatable properties like
`display` take part:

```css
.modal-card {
  opacity: 1;
  transform: none;
  transition: opacity 200ms ease-out, transform 200ms ease-out,
              display 200ms allow-discrete;
}
.modal[hidden] .modal-card {
  opacity: 0;
  transform: scale(0.96);
  display: none;
}
@starting-style {
  .modal-card { opacity: 0; transform: scale(0.96); }
}
/* Output: showing the modal fades and scales it in; hiding it still waits
   for the transition before display flips to none */
```

Without `@starting-style`, the fade-in never runs — the classic "exit animates,
entry doesn't" complaint.

## 10.2 Transforms — move without moving boxes

```css
.card:hover {
  transform: translateY(-4px);      /* lift — layout untouched */
}
.icon { transform: rotate(45deg); }  /* deg; turn also exists — 1turn = 360deg */
.logo { transform: scale(1.05); }   /* 1 = 100% */
.badge { transform: translateX(-50%); } /* % of the ELEMENT's own size */
```

A transform changes how a box is *painted*, not where it sits in layout. The
element still occupies exactly the space it always did: siblings don't move,
the scrollbar doesn't change, nothing reflows. That is the whole reason
transforms are the first tool to reach for.

Combine them in one declaration — **order matters** (transform functions apply
right-to-left, like matrix multiplication):

```css
transform: translateX(-50%) rotate(10deg);   /* rotate first, then shift */
```

Read it backwards: the box is rotated, then the rotated result is shifted left
by half its own width. Swap the two functions and you get a different picture —
the same two operations in the other order produce a different result, because
rotating after shifting pivots around a moved origin.

`transform-origin` picks the pivot (`center` default, `top left`, `50% 0`):

```css
.hinge { transform-origin: left center; transform: rotateY(30deg); } /* opens like a door */
```

Every rotate and scale pivots around that point. `rotateY` with a left-center
origin swings the box toward the viewer like a hinged door; move the origin to
`top center` and the same rotation reads as a sign flipping down from a rail.
Changing `transform-origin` changes the *feel* of an animation without
changing a single keyframe.

Percentages in `translate` are relative to the element's own box — that's why
`left: 50%; transform: translateX(-50%)` is the classic centering idiom
([chapter 6](06-flexbox.md) has better ones, but you'll meet this everywhere).
`scale(1.05)` grows the box 5% in both axes; `translateY(-100%)` moves a
element up by its own height, which is how hide-on-scroll headers are built.

The individual properties `translate`, `rotate`, and `scale` do the same job
as `transform` with their own syntax, and `translate: 0 -100%` behaves exactly
like the `transform` equivalent for animation purposes.

`transform` also creates a stacking context ([chapter 9](09-position-and-stacking.md))
— worth remembering when transforms start "breaking" z-index. That is also why
`position: fixed` inside a transformed ancestor stops being fixed: the
transform became a containing block.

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
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}
.badge { animation: pulse 1.6s ease-in-out infinite; }
```

`to { ... }` alone is shorthand for `from` being the element's current state.
Percentage stops (`0%`, `50%`, `100%`) let you place steps anywhere on the
timeline, and you can name as many as you need — nothing stops you writing
`25%` and `75%` too.

**The shorthand anatomy.** `animation: name duration timing-function delay
iteration-count direction fill-mode` — seven slots, all optional:

| Slot | Example | What it does |
| --- | --- | --- |
| name | `fade-in` | which `@keyframes` to run |
| duration | `300ms` | length of one cycle |
| timing-function | `ease-out` | the curve inside each segment |
| delay | `50ms` | wait before the first cycle |
| iteration-count | `3` or `infinite` | how many cycles |
| direction | `alternate` | forward, backwards, or ping-pong |
| fill-mode | `both` | state before the delay and after the end |

The most-used form:

```css
animation: fade-in 300ms ease-out both;
/*          `both` = apply the 0% state during the delay, keep the end state after */
```

Keyframe rules of thumb:

1. **`to { ... }` alone is enough** when the start = the element's normal
   state. Less CSS, fewer places for drift.
2. **`animation-fill-mode: both`** prevents the flash-of-unstyled-start during
   `delay`, and prevents snapping back at the end. Without it, an element with
   `opacity: 0` in the keyframes sits at full opacity during the delay, then
   jumps.
3. **Entrance animations** should be short (200–400ms) and usually `ease-out`.
   Anything longer and the user waits on your animation before they can read.
4. **`infinite` on decorative animations only** — and see §10.5 for the people
   who need them stopped.

**Easing per segment.** The timing-function in the `animation` shorthand sets
the curve for every segment, but you can override it inside a keyframe block —
useful when one animation should ease differently at different points:

```css
@keyframes overshoot {
  0%   { transform: translateX(-40px); animation-timing-function: ease-out; }
  60%  { transform: translateX(12px);  animation-timing-function: ease-in; }
  100% { transform: translateX(0); }
}
/* Output: the box darts in, overshoots past 0, then settles back */
```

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
to feel slow. The delays also stack with `animation-delay` on the element
itself, so a list of ten items with 60ms steps has its last item starting
600ms in — keep the total under about a second or the end of the list feels
broken. `forwards` (or `both`) keeps each item at its final `opacity: 1`;
without it, every item snaps back to invisible the moment its cycle ends.

## 10.4 Performance: the main thread vs the compositor

The browser's rendering pipeline ([chapter 1, §1.5](01-what-css-actually-does.md))
re-runs **layout** when geometry changes. Animating `width` or `top` triggers
layout + paint every frame — dozens of times a second, on the main thread, where
your JavaScript also lives. That's jank. A frame has about 16.7ms at 60fps;
spend it on layout and the page falls behind.

`transform` and `opacity` are handled by the **compositor**: the GPU moves
already-painted layers without touching layout or paint. Sixty frames per
second with room to spare.

```
 a style change (hover, class toggle, JS)
      │
      ▼
 ┌──────────── main thread — your JS also lives here ────────────┐
 │                                                               │
 │   Style ──► Layout ──► Paint                                  │
 │      ▲        ▲          ▲                                    │
 │      └── re-runs whenever geometry changes:                   │
 │          width, height, top, left, margin, padding…           │
 │                                                               │
 └───────────────────────────────────────────────────────────────┘
      │
      ▼
 ┌──────────── compositor (GPU) ────────────┐
 │   Composite: move already-painted        │
 │   layers around the screen               │
 │   (transform and opacity live here)      │
 └──────────────────────────────────────────┘
      │
      ▼
    screen — 60 fps means 16.7ms per frame. Animate on the bottom
             block and the expensive block above never runs.
```

```css
/* janky: layout every frame */
.panel { transition: top 300ms ease; }
.panel.open { top: 0; }

/* smooth: compositor only */
.panel { transition: transform 300ms ease; }
.panel.open { transform: translateY(0); }
```

Same visible result — the panel slides down — but the first version pays for
layout and paint on every one of the 300 milliseconds' worth of frames, and
pushes everything below it around while it does. The second version only moves
a layer that was already painted.

Also:

- **`will-change: transform`** hints that a transform is coming — it promotes
  the element to its own layer *before* the animation. Use it only on elements
  that are *about to* animate; leaving it on everything creates dozens of layers
  and wastes GPU memory. Remove it after (or let the browser manage it). It also
  creates a stacking context, so sprinkling it around can break z-index —
  the same trap as chapter 9's transform gotcha.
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
stops. It's the right default for *utility* motion: hovers, toggles, menus,
anything whose job is to change state quickly.

For *expressive* motion (a hero animation that's part of the design), do better
than collapsing it: offer a static composition instead.

```css
@media (prefers-reduced-motion: reduce) {
  .hero-visual { animation: none; }        /* show the resting state */
  .parallax { transform: none !important; }
}
```

The blunt reset has a wart worth knowing: `animation-duration: 0.01ms` still
runs the animation, so a `forwards`/`both` fill mode still lands on the final
state and an `infinite` loop still ticks over once. That is usually harmless,
but if an animation's end state hides content (`opacity: 0` at `100%`), the
reset can hide it. Set `animation: none` where the resting state is the one you
want.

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
middle outward. Set `transform-origin: left` for a left-to-right wipe. And the
`position: relative` on `.link` is load-bearing: without it the absolutely
positioned underline anchors to some other containing block, which is chapter
9's territory.)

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

Note the pairing: `background-size` is double the box so the gradient can
travel, and `linear` easing keeps the sweep at a constant speed — a shimmer
that eases in and out reads as a stutter.

## Where this shows up in real projects

1. **Button hover and press states**: `transform: scale(0.97)` on
   `:active`, a color change on `:hover`, both around 120–180ms.
2. **Modal open and close**: the scale-in from §10.6, with the scrim fading
   `opacity` alongside it.
3. **Accordion and disclosure chevrons**: one `rotate(180deg)` transition on a
   class toggle, no icon swapping.
4. **Skeleton loading screens**: the shimmer gradient, running only while data
   is actually in flight.
5. **Toast notifications** sliding in from the edge with `translateX`, then
   fading out on a timer.
6. **Screen transitions in a single-page app**: fade or slide the outgoing view
   with `transform`, driven by a class on the route container.
7. **Headers that hide on scroll**: `transform: translateY(-100%)` on a class,
   not `top: -100%` — one is a layer move, the other is layout every time.
8. **Reading-progress bars**: a fixed strip filled with `transform: scaleX()`
   rather than animating `width`.
9. **Form validation feedback**: a 3px `translateX` shake on the field when
   input fails, plus a color change that does not depend on the motion.
10. **Infinite loading spinners**: `animation: spin 800ms linear infinite` —
    one of the few places `linear` is the right easing.
11. **Staggered list entrances**: `animation-delay` via `:nth-child`, as in
    §10.3, for dashboard cards or search results appearing.
12. **Hover zoom on media cards**: `transform: scale(1.04)` on an
    `overflow: hidden` wrapper, so the image grows without moving anything.

## Common mistakes

| Symptom | Why | Fix |
| --- | --- | --- |
| The transition does nothing | The changing property isn't in `transition-property`, or it isn't interpolatable (`display`, `position`) | List it explicitly: `transition: background-color 200ms, transform 200ms` |
| Hover animates in, but leaving the hover snaps back instantly | Something else was animating too — `all` picks up properties you didn't intend | Drop `all`, name the properties |
| The exit animation never plays | The element is removed from the DOM instead of having its state changed | Toggle a class or attribute instead ([chapter 2, §2.7](02-selectors.md)) |
| An entrance animation flashes its unstyled start, or snaps back at the end | `animation-fill-mode` is missing, so the 0% state doesn't cover the delay or the end state | Use `animation-fill-mode: both` (or the `both` shorthand slot) |
| The animation feels janky — the page stutters while it runs | A layout property (`width`, `top`, `margin`) is being animated, re-running layout every frame on the main thread | Animate `transform` and `opacity` instead |
| A staggered list feels slow and drawn out | Per-item delay steps are too large, and delays stack across the list | Keep steps around 60ms and the total under ~1s |
| `will-change: transform` fixed one jank but broke a z-index, or the page got heavier | `will-change` creates a stacking context and promotes a layer; on many elements that means layer bloat | Apply it only to elements about to animate, remove it after |
| A spinner keeps spinning for users with reduce-motion enabled | No `prefers-reduced-motion` block, or an `infinite` animation that the blunt reset still ticks over | Add the §10.5 block, and use `animation: none` where the resting state is the right one |
| A newly shown element appears without animating | `display: none` leaves no previous style to transition from | Supply `@starting-style`, and `transition-behavior: allow-discrete` for `display` |
| The animated underline floats somewhere else over the page | Its parent has no `position: relative`, so the `::after` anchored to a different containing block | Restore the anchor ([chapter 9](09-position-and-stacking.md)) |

Two traps account for most of the wasted debugging time:

**The layout tax** is invisible until you profile. Moving `top` and moving
`transform: translateY` look identical in a screenshot; only the Performance
panel shows one of them spending 16ms per frame in layout. Get in the habit of
asking, of any animated property: does this change geometry?

**The missing exit** is a design bug, not a CSS bug. If an element is torn out
of the DOM on close, no amount of `transition` will animate it away. Structure
the markup so the element persists and its *state* changes — then both
directions animate for free.

## Practice

1. Animate a card's hover with `top`/`left` first, then with `transform`.
   Open the Performance panel and compare frame timings. What you should
   observe: the `top`/`left` version shows layout work every frame; the
   `transform` version stays in composite.
2. Build the staggered list entrance with `animation-delay` and `:nth-child`.
   Tune the step size: 30ms, 60ms, 120ms — write down which feels best. Past
   about 100ms per step the list should start to feel slow.
3. Write a 200ms modal transition with `cubic-bezier(.2,.9,.3,1)` and compare
   it against `ease` and `linear`. Feel why easing is half the design —
   `linear` should read as robotic where the bezier reads as snappy.
4. Toggle your OS's "reduce motion" setting (macOS: Accessibility → Display;
   Windows: Settings → Accessibility → Visual effects → Animation effects) and
   visit your favorite animated site. Note what they did about it — collapsed
   durations, swapped to a static composition, or ignored the setting
   entirely.
5. Make the underline-from-center link, then break it by removing
   `position: relative` from the parent — see where the underline goes. That
   is a containing-block bug from chapter 9, showing up in a motion recipe.
6. Take the spinner from §10.3 and add `.spinner:hover { animation-play-state: paused; }`.
   What you should observe: the rotation freezes mid-frame on hover and resumes
   exactly where it stopped when you leave — no restart, no jump.
7. Rewrite the `overshoot` keyframes so each segment has a different curve,
   then remove the per-segment `animation-timing-function` lines. The motion
   should flatten from "darts in and settles" to one uniform ease.

## Questions

1. What are the four slots of the `transition` shorthand, in order, and what
   does each one control?
2. Name the two properties that animate on the compositor, and explain what
   happens to the rest of the page when you animate `width` instead.
3. What is the difference between a transition and a `@keyframes` animation —
   in terms of how each one starts?
4. Why does `animation-fill-mode: both` matter when an animation has a delay?
5. What does `transform-origin` change, and why does it alter the feel of an
   animation without changing any keyframes?
6. Why does `transform: translateX(-50%)` follow `left: 50%` in the classic
   centering idiom — what is the percentage relative to?
7. What does the blunt `prefers-reduced-motion` reset do to every animation on
   the page, and when do you need something more tailored?

## Answers

1. **Property, duration, easing, delay** — in that order:

   ```css
   transition: background-color 200ms ease-out 50ms;
   /*            ▲property        ▲duration ▲easing ▲delay */
   ```

   Each slot is optional and can also be set as its own longhand
   (`transition-property`, `transition-duration`, …). Comma-separate the whole
   pattern to animate several properties at once.

2. **`transform` and `opacity`.** Everything else — `width`, `height`, `top`,
   `margin`, `padding` — changes geometry, so the browser re-runs **layout**
   for the affected elements and then repaints them, every frame, on the main
   thread where your JavaScript also queues up. The compositor path skips both:

   ```css
   /* layout every frame */
   .box { transition: width 300ms ease; }
   .box.open { width: 400px; }

   /* composite only */
   .box { transition: transform 300ms ease; }
   .box.open { transform: translateX(200px); }
   ```

3. **A transition waits for a trigger** — it runs when a computed value
   changes (hover, class, attribute) and interpolates from the old value to
   the new one. **A `@keyframes` animation is self-running**: it starts when
   applied (after any delay), follows the timeline you wrote, and needs no
   external trigger:

   ```css
   .box { transition: transform 200ms ease; }  /* runs on state change */
   .box:hover { transform: scale(1.05); }

   .box { animation: pulse 1.6s ease-in-out infinite; }  /* runs now, forever */
   ```

4. **Without fill mode, the animation only owns the element during its active
   window.** With a delay, the 0% state isn't applied yet — the element shows
   its unstyled start — and after the last frame it snaps back to the CSS
   default. `both` covers both gaps (the shorthand `forwards` only covers the
   end):

   ```css
   .item { opacity: 0; animation: fade-in 400ms ease-out both; }
   /* Output: stays at opacity 0 during any delay, lands on 1 and stays */
   ```

5. **`transform-origin` is the pivot point** that every rotate and scale is
   measured from. Same rotation, different origin, different motion:

   ```css
   .door { transform-origin: left center; transform: rotateY(30deg); }  /* swings open */
   .sign { transform-origin: top center;   transform: rotate(15deg); }  /* swings from a rail */
   ```

   That is why it changes the feel without touching a single keyframe: the
   keyframes say "rotate 30deg", the origin decides what rotating means.

6. **Percentages in `translate` are relative to the element's own box**, not
   its containing block. `left: 50%` moves the element's left edge to the
   middle of the container; the element then sticks out to the right by its own
   width. `translateX(-50%)` pulls it back by half of *its own* width, so the
   center lines up:

   ```
   container │ element            │
   ├──── 50% ────┤████████│
                      └─ translateX(-50%) shifts ◄───┘ centers it
   ```

   Compare `left: 10%` (10% of the container) with `translateX(10%)` (10% of
   the element) — two different reference boxes for the same-looking number.

7. **The blunt reset** sets every `animation-duration`, `transition-duration`
   and `scroll-behavior` to near-zero with `!important`, so all motion lands
   instantly and every animation runs exactly once. It is right for utility
   motion — hovers, menus, toggles. For expressive motion you should do better:
   replace the animation with a static composition rather than a 0.01ms
   version of itself.

   ```css
   @media (prefers-reduced-motion: reduce) {
     *, *::before, *::after {
       animation-duration: 0.01ms !important;
       animation-iteration-count: 1 !important;
       transition-duration: 0.01ms !important;
     }
     .hero-visual { animation: none; }   /* the resting state, not a blink */
   }
   ```

   And if your animation is the only signal that something happened, add a
   non-motion channel: text, colour, an icon.

## What you know now

- The `transition` anatomy, which properties to animate, and easing as design.
- `transform` mechanics — order, origins, and why transforms don't cause layout.
- `@keyframes` animations, fill modes, per-segment easing, and staggered
  entrances.
- The performance rule: **`transform` + `opacity` on the compositor**, everything
  else pays the layout tax — and how to see it in the Performance panel.
- `prefers-reduced-motion` — and the principle that motion must never be the
  only channel.

Next: [Custom properties](11-custom-properties.md) — CSS variables, theming,
and the design-token pattern.
