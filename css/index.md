---
layout: default
title: CSS
parent: Home
nav_order: 1
has_children: true
permalink: /css/
---

# CSS — from zero to dangerous

CSS is the shortest language you'll ever "know" and the one with the deepest floor.
The syntax takes an afternoon. The mental models — cascade, box model, axes,
stacking contexts — take longer, and they're what separate people who can style a
page from people who can fix any page.

This is the complete path, basic to advanced. Read in order the first time.

## The path

### Foundations

1. **[What CSS actually does](01-what-css-actually-does.md)** — how a stylesheet
   reaches the browser, how a rule is built, and the three-line version of the
   cascade that explains 90% of "why is my style not applying?" panic.
2. **[Selectors](02-selectors.md)** — how to point at elements with precision:
   classes, combinators, pseudo-classes, pseudo-elements, and the specificity
   scoreboard.
3. **[The box model](03-the-box-model.md)** — every element is a box. Padding,
   border, margin, `box-sizing`, and margin collapse (yes, it's supposed to do
   that).

### Making things look like something

4. **[Color and backgrounds](04-color-and-backgrounds.md)** — color formats,
   gradients, background shorthand, and contrast that doesn't exclude people.
5. **[Typography](05-typography.md)** — font stacks, line-height, web fonts, and
   why `vertical-align` lies.

### Layout — the two big engines

6. **[Flexbox](06-flexbox.md)** — one-dimensional layout. Axes, alignment, and the
   four centering incantations (one of them actually works every time).
7. **[Grid](07-grid.md)** — two-dimensional layout. Tracks, `fr`, areas, and the
   three-line responsive pattern that replaces a pile of media queries.

### The modern layer

8. **[Responsive design](08-responsive-design.md)** — units, mobile-first media
   queries, fluid type with `clamp()`, and images that stop overflowing.
9. **[Position and stacking](09-position-and-stacking.md)** — relative, absolute,
   fixed, sticky, and the stacking-context rules that explain every `z-index`
   betrayal.
10. **[Motion](10-motion.md)** — transitions, transforms, keyframe animations, and
    moving pixels without moving frames.
11. **[Custom properties](11-custom-properties.md)** — CSS variables, theming, and
    the design-token pattern.
12. **[The cascade, deep](12-cascade-deep-dive.md)** — origins, importance,
    `@layer`, `inherit`/`initial`/`unset`/`revert`, and an `!important` policy you
    can defend in code review.

## Suggested rhythm

Read a chapter with a scratch file open beside you. Every chapter has "try it"
sections — do them, break the examples on purpose, then fix them. That loop is the
whole trick.

When a chapter says *"the gotcha that bites everyone"* — believe it. Those boxes
exist because the author got bitten by each one, most of them twice.
