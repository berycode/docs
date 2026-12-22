---
layout: default
title: The cascade, deep
parent: CSS
nav_order: 12
---

# The cascade, deep

You met the cascade in [chapter 1](01-what-css-actually-does.md) — three lines:
important, specificity, source order. This chapter is the full engine: the
origins behind those lines, `!important` explained honestly, `@layer` (the
feature that finally made large stylesheets tractable), the four keywords that
reset properties, and how all of it applies when a page speaks more than one
language.

## 12.1 Origins: where a declaration comes from

Every declaration has an **origin**, and origin beats specificity:

```
Most important ────────────────────────────► least important

1. User-agent !important     (browser's forced styles)
2. User !important           (the reader's stylesheet, e.g. "make text bigger")
3. Author !important         (your !important)
4. Author normal             (your stylesheet)          ┐ the normal
5. User normal               (reader overrides)         ┘ middle ground
6. User-agent normal         (browser defaults)
```

The practical takeaways:

- **A reader's accessibility stylesheet can beat your `!important`.** If a user
  sets "minimum font size" or a forced-colors mode, your styles yield. That's
  a feature — don't fight it.
- **Between normal declarations, your author styles beat the UA's defaults**
  (which is why you barely notice the origin system at all).
- **`!important` reverses the order *within* origin**: your `!important` beats
  your normal rules, and the reader's `!important` beats yours.

Same-origin ties then fall through to specificity → source order, exactly as
chapter 1 promised.

## 12.2 `!important` — the honest chapter

`!important` is not a bug or a sin; it's a **cascade-flipping flag for a single
declaration**. It exists for three legitimate audiences:

1. **Utility classes** that must win regardless of component styles:
   `.mt-0 { margin-top: 0 !important; }` — the whole point of a utility is
   overriding whatever else is there.
2. **User/reader styles** and accessibility overrides.
3. **Emergency fixes** where you cannot touch the losing selector (third-party
   widget, inline style in generated markup).

Everything else about `!important` is damage:

```css
/* the arms race — every future edit needs a bigger bomb */
.card { border: 2px solid !important; }
.card.urgent { border: 4px solid !important; }        /* beats the first… */
#main .card.urgent { border: 6px solid !important; }  /* …until this */
```

**The rule that keeps you out of it:** fix specificity problems *structurally* —
move rules down, add a class, scope with a parent class, or use `:where()` for
zero-specificity bases ([chapter 2, §2.6](02-selectors.md)). `@layer` (below)
solved the other half of the problem: ordering *without* importance at all.

**Interaction with custom properties and shorthand:** `!important` applies per
declaration — `color: red !important` doesn't make your whole rule important.
And a custom property with `!important` wins its name in every `var()` use.

## 12.3 `@layer` — order without specificity

`@layer` declares **layers of stylesheets**, ordered explicitly. Later layers
win over earlier ones *regardless of specificity*:

```css
@layer reset, base, components, utilities;

@layer reset {
  * { margin: 0; box-sizing: border-box; }
}
@layer base {
  body { font-family: system-ui; line-height: 1.6; }
  a { color: var(--color-primary); }
}
@layer components {
  .btn { background: gold; padding: 0.5rem 1rem; }
}
@layer utilities {
  .mt-0 { margin-top: 0; }     /* wins over .btn's margin — later layer, no !important */
}
```

The first line (`@layer reset, base, components, utilities`) declares the order
once; blocks later in the file attach to those names. Properties outside any
layer (unlayered styles) act like the *highest-priority normal layer* — unlayered
beats layered. That's deliberate: a quick `style.css` without layers overrides a
layered system.

**Why this matters:** specificity stops being a ranking system and becomes a
*within-layer* detail. Your utility layer can be full of one-class selectors
that always win — no `!important` anywhere.

Layer rules:

- Layers are ordered by first appearance (or the explicit statement above).
- **Nested `@layer` rules** work and keep component styles namespaced.
- **Media queries and `:where()` compose with layers** — a layered rule inside
  a media query still sits in its layer.
- Specificity still decides *within* a layer, so keep each layer internally
  consistent.

**When to use it:** any project with more than one author or more than ~500
lines of CSS. The classic split — `reset → base → components → utilities` —
mirrors how most systems are already conceptually organized.

## 12.4 The keyword quartet: `inherit`, `initial`, `unset`, `revert`

Four keywords you can put on the right side of *any* property. They answer
"different questions" — and knowing which question is the whole trick:

```css
.child { color: inherit; }      /* take my parent's computed value */
.child { color: initial; }      /* the spec's default for THIS property (e.g. black) */
.child { color: unset; }        /* inherit if inherited, initial if not */
.child { color: revert; }       /* roll back to the previous origin (e.g. UA default) */
```

Decision table:

| Keyword | Question it answers |
| --- | --- |
| `inherit` | "be like my parent" — regardless of whether the property normally inherits |
| `initial` | "the spec default" — ignore parent *and* browser defaults |
| `unset` | "as if I'd never written it" — inherit for inheritable props (`color`), initial for the rest (`padding`) |
| `revert` | "undo my origin" — back to what the *previous origin* says (usually the browser's default style) |
| `revert-layer` | like `revert`, but rolls back to the previous `@layer` |

The subtle difference — **`unset` vs `revert`**:

```css
/* Browser default: a { color: blue; text-decoration: underline; } */

a { color: unset; }     /* color IS inheritable → becomes inherited (often black) */
a { color: revert; }    /* → back to blue (the UA's value) */

a { text-decoration: unset; }    /* not inheritable → none (initial) */
a { text-decoration: revert; }   /* → underline (the UA's value) */
```

`unset` says "forget my origin's value entirely"; `revert` says "roll back to
whatever was true before *my* stylesheet." In a page with user styles or browser
extensions, `revert` respects those — `unset` steamrolls them. For the common
case of *undoing your own reset*, `revert` is often the more polite choice.

**Where each earns its keep:**

```css
/* reset that respects user/browser preferences instead of nuking them */
button { all: revert; }              /* "look like a button again" */

/* a component that refuses inherited text color (badges, code) */
.badge { color: revert; }

/* the nuclear reset — everything to spec defaults, then rebuild */
.all-reset { all: initial; }

/* scoped overrides: let the base layer show through */
.override { padding: revert-layer; }
```

`all: initial` / `all: unset` / `all: revert` shorthand-sets *every* property —
handy for widget roots, dangerous mid-page (`all` doesn't set `direction` or
`unicode-bidi`, deliberately).

## 12.5 Logical properties and writing direction

One more cascade-adjacent topic, because it interacts with everything above:
physical vs logical properties.

```css
/* physical — absolute compass directions */
margin-left: 1rem;
padding-top: 1rem;
border-left: 2px solid;
text-align: left;

/* logical — relative to the writing direction */
margin-inline-start: 1rem;
padding-block-start: 1rem;
border-inline-start: 2px solid;
text-align: start;
```

In `dir="rtl"` (Arabic, Hebrew, Urdu), `margin-inline-start` flips to the right
side automatically; `margin-left` stays on the left. **New code should default to
logical properties** — `margin-block`/`margin-inline`, `padding-*`, `inset-*`,
`border-*`, `text-align: start/end` — and RTL support becomes free instead of a
rewrite.

```css
/* this works in both directions, forever */
.sidebar {
  margin-inline-end: 1rem;
  border-inline-start: 3px solid var(--color-brand);
  text-align: start;
}
```

The cascade applies identically to both families — the only difference is which
axis they resolve against. And yes: the bug I hit in a real project this year
(logical margins resolving to the wrong side under `direction: rtl`) is exactly
the class of problem this chapter's mental models exist to debug — when
something paints wrong, ask *which origin, which layer, which specificity, which
axis* — and the answer usually falls out.

## 12.6 Debugging the cascade: a procedure

When a style is wrong, don't guess — walk the chain:

1. **Is the declaration even there?** Devtools → Styles pane → look for
   struck-through rules (specificity losers, invalid-at-computed-value,
   unknown properties).
2. **Which origin?** Is a reader stylesheet or extension overriding you?
   (Check with `revert` temporarily, or disable extensions.)
3. **Which layer?** `@layer` names show in the Styles pane; confirm the order
   statement exists and is what you think.
4. **What's the computed value?** Computed panel → the truth after cascade,
   inheritance, and unit conversion.
5. **Is it inheritance?** If the *parent* has no value to give, `inherit` yields
   the initial value — check the whole chain, not just the element.
6. **Is it a shorthand reset?** [Chapter 1, §1.7](01-what-css-actually-does.md) —
   the property you set may be getting clobbered by a shorthand written later.

## 12.7 Try it

1. Build the four-layer example from §12.3. Add a high-specificity selector in
   `base` and a one-class utility in `utilities` — watch the utility win with
   no `!important`.
2. Demonstrate the origin order: add `p { color: red !important; }` to your
   page, then use devtools' *emulate user stylesheet* (or a browser extension)
   to override it. Confirm who wins.
3. On an `<a>` inside a container with a `color`, apply `inherit`, `initial`,
   `unset`, and `revert` one at a time and record the result. Build the
   decision table yourself.
4. Translate a physical-property stylesheet to logical properties, then flip
   `dir="rtl"` on the page and watch everything land correctly with zero
   changes.
5. Debug a planted bug: give `.card` a rule, then add `#page .card` later —
   find which one wins and *why*, using only devtools' Styles pane.

## What you know now

- The origin hierarchy behind the three-line cascade — and why reader
  `!important` beats yours.
- `!important` as a tool with a narrow legitimate range (and its replacement:
  `@layer`).
- Layered stylesheets: `reset → base → components → utilities`, ordering
  without specificity inflation.
- `inherit` / `initial` / `unset` / `revert` — which question each answers.
- Logical properties as the RTL-safe default, and a six-step cascade-debugging
  procedure.

That's the whole language — foundations, selection, boxes, color, type, the two
layout engines, responsiveness, position, motion, variables, and the cascade
itself. What's left is practice: build things, break them deliberately, and
read other people's CSS with devtools open. The floor goes deeper (containment,
view transitions, anchor positioning, subgrid), but everything above is the
ground everyone stands on.
