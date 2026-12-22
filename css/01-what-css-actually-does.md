---
layout: default
title: What CSS actually does
parent: CSS
nav_order: 1
---

# What CSS actually does

Here's the whole job in one sentence: **HTML says what things are, CSS says what
things look like, JavaScript says what things do.** When you're writing CSS, you're
the art director of a document that already knows its own content.

This chapter gets you from zero to understanding why a style "doesn't apply" — the
question you'll ask yourself roughly once a week for the rest of your career.

## 1.1 How a stylesheet reaches the page

A browser fetches your HTML, finds references to CSS, fetches those too, and builds
a model of the page before painting a single pixel. There are four ways to attach
CSS, in the order you'll actually use them:

**External file — the normal way.** One stylesheet, cached forever, reused across
every page:

```html
<head>
  <link rel="stylesheet" href="/styles.css" />
</head>
```

**A `<style>` block — for one-off pages and critical CSS:**

```html
<style>
  body { background: #fdf6e3; }
</style>
```

**Inline style — for a single element, one property:**

```html
<p style="color: crimson">Urgent, apparently.</p>
```

**`@import` inside a stylesheet — legal, but it serializes your loads:**

```css
@import url("reset.css");
```

The reason `@import` fell out of favor: the browser has to download `styles.css`
before it even discovers `reset.css`, one wait after another. `<link>` tags in the
HTML let the browser start both downloads at once. Rule of thumb: `@import` for
things you'll never notice (a font stylesheet you bundled), `<link>` for everything
else.

> **Rule you'll keep:** inline styles beat everything else *except* `!important`.
> They're also a maintenance nightmare at scale — they mix presentation into your
> markup, and they can't be overridden without another inline style. Reach for a
> class instead. Inline is for when you genuinely need one element to be different
> and there's no class system to hang it on.

## 1.2 The anatomy of a rule

Every style looks the same: a **selector** that points at elements, and a block of
**declarations** — property/value pairs — to apply.

```css
/* selector */      /* declarations */
.card {
  padding: 1rem;        /* property: value; */
  border: 2px solid black;
  background: #fffbea;
}
```

Read it aloud like a sentence: *"For every element with class `card`, set padding
to 1 rem, border to 2 pixels solid black, background to this cream color."* If you
can't read your own CSS as a sentence, the selector is probably doing too much.

Three details that trip up everyone at the start:

- **The colon separates property from value.** `padding: 1rem;`
- **The semicolon ends each declaration.** Miss one and the *next* declaration gets
  swallowed. Most editors will not save you here; they'll just let you be wrong.
- **The braces wrap the block.** Comments are `/* like this */` — there is no `//`
  line comment in CSS. (Not yet, anyway. `//` inside plain CSS is still not
  shipped everywhere; inside Sass/Less it works, which is where the confusion comes
  from.)

## 1.3 The cascade, in three lines

When two rules want to style the same element, CSS doesn't panic — it follows an
order of operations. The compressed version:

1. **Important beats normal.** (`!important` — the grenade; [chapter 12](12-cascade-deep-dive.md))
2. **Specificity beats source order.** A more precise selector wins over a vaguer
   one, no matter where it appears.
3. **Source order breaks ties.** Same specificity? The rule written *later* wins.

That's it. That's the engine. Every "why isn't my CSS working?" mystery resolves to
one of these three lines. Example:

```css
p { color: blue; }
p { color: red; }

/* Every paragraph is red. Same selector, later wins. */
```

```css
p { color: blue; }
.intro { color: green; }

/* <p class="intro"> is green: class selector (0-1-0) outranks
   element selector (0-0-0), position irrelevant. */
```

Specificity is a score. You'll meet the full scoreboard in
[chapter 2](02-selectors.md); for now, know that a class beats an element, an ID
beats a class, and inline style beats all three.

## 1.4 Inheritance — the other way styles travel

The cascade isn't the only path. Some properties **inherit**: if you don't set
`color` on a `<p>`, it takes its parent's `color`. This is why setting `color` and
`font-family` on `<body>` styles the entire page — everything descends from it.

Which properties inherit is not guessable intuition; it's a per-property decision
made by the spec. Text-ish properties inherit (`color`, `font-*`, `line-height`,
`letter-spacing`). Box properties don't (`padding`, `border`, `margin`,
`background` — imagine if padding leaked into every child; boxes would inflate
forever).

```css
body {
  color: #222;
  font-family: Georgia, serif;
}

/* Every element without its own color inherits #222,
   unless it's a link — <a> has its own default color. */
```

That last parenthetical is the first taste of a real-world annoyance: browsers ship
**default styles** (a UA stylesheet) for every element. Your CSS competes with
those defaults; that's what a "reset" or "normalize" stylesheet is about — wiping
the slate before you start. You don't need one to read these docs, but know they
exist.

## 1.5 What the browser does with your rules

The path from "file on disk" to "pixels on screen" has named stages. You don't need
them day to day, but they explain performance complaints later:

```
  HTML ──► DOM ─┐
                ├──► render tree ──► layout ──► paint ──► composite
  CSS  ──► CSSOM┘      │              │          │           │
                       │              │          │           └─ layers merged,
                       │              │          │               GPU sends to screen
                       │              │          └─ pixels, colors, shadows drawn
                       │              └─ every box gets a position and size
                       └─ visible nodes + their computed styles
```

Two consequences worth remembering now:

- **Layout is the expensive part.** Changing a box's size (width, padding,
  position) forces downstream boxes to be re-laid-out. Changing only colors
  (paint) skips that. This is why `transform: translate()` animations are smooth
  and animating `left` is not — [chapter 10](10-motion.md).
- **"Computed style" is a real thing.** Open devtools, click any element, and the
  Computed panel shows the final values *after* cascade, inheritance, and unit
  conversion (`1rem` → `16px`). When something makes no sense, the computed panel
  is where the truth lives.

## 1.6 Read this before your first panic: "my style isn't applying"

When a rule does nothing, it's one of six things. In order of how often each one
bites:

1. **Typo in the selector.** `.carrd` doesn't match `class="card"`. CSS fails
   silently — no error, no warning, just nothing.
2. **Typo in the property or value.** `colour: red` is not `color: red`. Unknown
   properties are dropped without ceremony. Unknown *values* on a known property
   too (`color: reddish` is not a thing).
3. **Specificity lost.** Someone else's rule is more specific, or an inline style
   is in the way. Check with devtools' *Styles* pane — it shows every rule matching
   the element, with losers crossed out.
4. **Source order lost.** Same specificity, and your rule comes first. Move it
   down, or raise specificity honestly (add a class — not a fourth ID).
5. **The element you styled isn't the element on screen.** Frameworks render extra
   wrappers; `:hover` styles are attached to a parent that isn't where your cursor
   is. Inspect the actual DOM.
6. **Shorthand swallowed a longhand.** Covered next — it deserves its own section.

## 1.7 Shorthand vs longhand: the trap in the middle of the road

Many properties are shorthands that set several values at once. `border`,
`background`, `margin`, `padding`, `font`, `transition`, `animation`, `grid-area`,
`overflow` — all of them write multiple longhand properties in one go.

```css
.card {
  border: 2px solid black;
}

.card:hover {
  border-color: crimson;   /* longhand: only changes the color */
}
```

That's the good version — longhand after shorthand, touching only what you mean.
The trap is the reverse:

```css
.card {
  border: 2px solid black;
}

.card.urgent {
  border: 4px dashed crimson;   /* fine so far */
}

.card {
  border-style: solid;          /* written LATER — resets style for everyone,
                                   keeps border-width and color from before? NO:
                                   border-style is a longhand; it only touches
                                   style. Width stays 4px, color stays crimson,
                                   style becomes solid. */
}
```

Shorthands **reset every longhand they cover to its initial value** for the ones
you don't mention. `border: 4px dashed crimson` is really four declarations:
width, style, color — and if you'd previously set `border-radius`… no, radius
isn't part of `border` — but `border-top` *is* four values where the missing ones
default to `0`. The mental model:

> **A shorthand is a full assignment, not a merge.** Anything it can set, it sets —
> to what you wrote, or to the default if you didn't write it.

Same story with `background: url(x.png) no-repeat center / cover` (position,
repeat, size, color all reset), `font: italic bold 1rem/1.5 Georgia, serif`
(resets font-variant, font-stretch, and more — which is why `font` shorthand
silently eats your `line-height` sometimes), and `margin: 1rem 2rem` (top/bottom
1rem, left/right 2rem — and the missing sides are `0`, not "unchanged").

## 1.8 Try it

Open any page you use daily, open devtools, and run this experiment — it takes five
minutes and teaches more than an hour of reading:

1. Inspect the page's main heading. In the Styles pane, find the `color` rule.
2. Click the color swatch and drag it around. Watch the page change live.
3. Now check a box's `padding`. Change `16px` to `40px`. Notice how *everything
   below it moves* — that's layout re-running.
4. Find a rule with a selector like `nav ul li a`. Delete the whole rule. Nothing
   catastrophic happens — that's specificity surviving on inheritance and other
   rules.
5. In the Computed panel, search for `display`. See the inherited chain.

You just did the entire feedback loop of CSS: **change → recompute → re-layout →
paint.** Everything after this chapter is vocabulary for making that loop do what
you want.

## What you know now

- Where stylesheets come from and which attachment method to use.
- How to read a rule as a sentence, and why missing semicolons eat declarations.
- The cascade in three lines: important → specificity → source order.
- Inheritance vs. the cascade, and why `body { color }` styles the world.
- The six real reasons a style "doesn't apply."
- Shorthands assign; they don't merge.

Next: [Selectors](02-selectors.md) — pointing at exactly the elements you mean,
and the scoreboard that decides which rule wins when you point twice.
