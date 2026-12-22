---
layout: default
title: Custom properties
parent: CSS
nav_order: 11
---

# Custom properties

CSS variables look like a small feature — `--name: value` — and they're actually
a programmable layer inside the language: inheritance, runtime updates,
fallbacks, and even math. This chapter is how to use them well, and the
design-token system they make possible.

## 11.1 Declaring and using

```css
:root {
  --brand: gold;
  --radius: 8px;
}

.button {
  background: var(--brand);              /* use it */
  border-radius: var(--radius);
  padding: var(--space, 0.5rem);         /* fallback when --space is unset */
}
```

Rules:

- **Declare with `--`, read with `var()`.** The prefix is mandatory — `--` is
  what makes it a custom property (not `@variable` or `$var` — those are
  preprocessor syntax, and this chapter is plain CSS).
- **Custom properties inherit.** Declared on `:root`, every element sees them —
  which is why the convention is to define the design system on `:root`.
- **`var()` is a text substitution, not a value.** The browser replaces the
  `var()` with the *token* at computed-value time. This has a subtle
  consequence: a custom property can hold *anything* — a full declaration, a
  partial value:

  ```css
  :root { --shadow: 0 4px 12px rgb(0 0 0 / 0.15); }
  .card { box-shadow: var(--shadow); }        /* works — three tokens */
  ```

- **Fallbacks** are the second argument: `var(--missing, 1rem)`. The fallback
  can be another `var()` chain. Note it's only used when the property is *not
  defined* — not when it's invalid.

### The invalid-at-computed-value trap

This bites everyone once:

```css
:root { --gap: 16px; }

@media (min-width: 900px) {
  :root { --gap: 24px; }
}

.card { padding: var(--gap); }
```

That works. But:

```css
.card { padding: var(--gap, 16px); }
@media (min-width: 900px) {
  .card { padding: var(--wrong-name); }   /* --wrong-name doesn't exist */
}
```

When `var()` has no fallback and the property doesn't exist, the declaration
becomes **"invalid at computed-value time"** — the property is treated as
*unset* (inherited for inheritable properties, initial otherwise), **not** as
"keep the previous value." So a typo doesn't fall back to your earlier rule; it
falls back to the *default*. Devtools shows these declarations struck through —
go looking for struck-through rules when a style mysteriously reverts.

## 11.2 Where to put them: `:root` and friends

```css
:root {
  /* the whole system at the top */
  --color-ink: #1a1a1a;
  --color-paper: #fdf6e3;
  --color-brand: #f5c518;
  --font-body: "Inter", sans-serif;
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 1rem;
  --radius: 8px;
  --shadow: 0 4px 12px rgb(0 0 0 / 0.12);
  --z-sticky: 10;
  --z-modal: 1000;
}
```

Because custom properties inherit, one `:root` block themes the entire document.
Scoped overrides work the same way — override a variable on a subtree:

```css
.dark {
  --color-ink: #f0f0f0;
  --color-paper: #161616;
  --shadow: 0 4px 12px rgb(0 0 0 / 0.5);
}
```

Every element inside `.dark` now uses the dark values — **no selector-by-selector
dark mode needed.** This is the killer feature: *theme by swapping variables, not
by re-declaring styles.*

```css
/* the whole dark theme in one rule */
.dark {
  --color-ink: #f0f0f0;
  --color-paper: #161616;
}
body { background: var(--color-paper); color: var(--color-ink); }
```

A theme toggle in JavaScript is then literally one class:

```js
document.documentElement.classList.toggle("dark");
```

## 11.3 Runtime and interactivity

Custom properties update live — from media queries, from JavaScript, from
container queries:

```css
@media (prefers-color-scheme: dark) {
  :root { --color-ink: #eee; --color-paper: #111; }
}
```

```js
// JS writes them like any style
document.documentElement.style.setProperty("--brand", "crimson");
// read one
getComputedStyle(document.documentElement).getPropertyValue("--brand"); // "crimson"
```

```css
/* container queries — a component's tokens depend on its own space */
.card-host { container-type: inline-size; }
@container (max-width: 400px) {
  .card-host { --card-pad: 0.75rem; }
}
```

**CSS-only tricks** fall out of this:

```css
/* width-dependent spacing with zero JS */
:root { --pad: clamp(1rem, 4vw, 3rem); }

/* a "scale" token driven by a custom property on a slider input */
input[type="range"] { --value: 50%; }
input[type="range"] {
  background: linear-gradient(to right, gold var(--value), #eee var(--value));
}
```

## 11.4 The design-token pattern

A design system is just custom properties with naming discipline:

```css
:root {
  /* primitive tokens — the raw palette */
  --gold-300: oklch(85% 0.12 85);
  --gold-500: oklch(70% 0.15 85);
  --ink-900: oklch(20% 0.02 250);

  /* semantic tokens — what they're FOR */
  --color-primary: var(--gold-500);
  --color-surface: #fdf6e3;
  --color-ink: var(--ink-900);
  --color-danger: crimson;

  /* component tokens — optional, per widget */
  --button-radius: 0;          /* BeryCode-style hard corners */
}
```

Two levels — **primitive → semantic** — is the sweet spot. Components only ever
reference *semantic* tokens (`var(--color-primary)`), so re-theming means
re-pointing the semantic layer, and no component code changes.

**Theme variants** become alternate assignments of the same semantic names:

```css
[data-theme="dark"] {
  --color-primary: var(--gold-300);   /* lighter brand on dark */
  --color-surface: #161616;
}
[data-theme="high-contrast"] {
  --color-ink: #000;
  --color-surface: #fff;
}
```

> **The discipline that makes this work:** components must never hardcode a
> primitive. `background: var(--gold-500)` in a button is a future bug —
> `var(--color-primary)` is the contract.

## 11.5 Math with `calc()` — and the `--var * 1px` trick

Custom properties hold *tokens*, so they compose in `calc()`:

```css
--space-unit: 4px;
margin: calc(var(--space-unit) * 3);        /* 12px */
```

The classic unitless-number pattern:

```css
:root { --border-w: 3; }
.card {
  border: calc(var(--border-w) * 1px) solid var(--color-ink);
  /* now --border-w can be driven by JS or a query with pure numbers */
}
```

(`border: var(--border-w) solid black` would fail — you can't put a bare `3`
where a length is expected. The `* 1px` converts.)

You can also *compose* variables:

```css
--shadow-hard: 4px 4px 0 var(--color-ink);
.card { box-shadow: var(--shadow-hard); }
.card:hover { box-shadow: 6px 6px 0 var(--color-ink); }  /* one token, bigger */
```

And with `@property` (the modern addition), custom properties gain **types** and
**animation**:

```css
@property --progress {
  syntax: "<number>";
  initial-value: 0;
  inherits: false;
}

.ring {
  --progress: 0.75;
  background: conic-gradient(gold calc(var(--progress) * 360deg), #eee 0);
  transition: --progress 400ms ease;      /* yes, the variable animates */
}
```

Without `@property`, `--progress` is an untyped string and can't interpolate.
Typed custom properties are how you animate gradient stops and similar
previously-impossible things.

## 11.6 Naming conventions

Whatever you pick, be consistent. The ecosystem has converged on two styles:

```css
/* 1. Layered / tiered (very common in design systems) */
--color-primary-hover;
--font-size-body;
--space-md;

/* 2. Shorthand-first (very common in Tailwind-adjacent systems) */
--bg-primary;
--text-muted;
--radius-lg;
```

Conventions worth adopting:

- **Group by prefix**: `--color-*`, `--space-*`, `--font-*`, `--z-*`, `--ease-*`.
- **Semantic over literal**: `--color-danger` beats `--color-red-500` at usage
  sites (the primitive can still exist for mixing).
- **Keep the scale short**: five spacing steps beat fourteen. Tokens are
  decisions — every token you add is a decision everyone must now make.
- **Reserve `--` + `kebab-case`** everywhere (the only legal syntax anyway).

## 11.7 Try it

1. Move a project's five most-used values into `:root` variables and replace
   their usages. Change one variable and watch the whole page update.
2. Build a dark theme purely by overriding variables on `.dark` — zero changes
   to component selectors. Toggle the class in devtools' console.
3. Reproduce the invalid-at-computed-value trap: reference a misspelled
   variable in a media query and observe the property *resetting* rather than
   falling back. Find the struck-through declaration in devtools.
4. Do the `--border-w * 1px` trick, then drive `--border-w` from a range input
   with JS. Watch the border thicken live.
5. Animate a conic-gradient progress ring with `@property --progress`. Then
   try it *without* `@property` and watch it fail to interpolate.

## What you know now

- Declaration, inheritance, fallbacks — and the invalid-at-computed-value trap.
- Theming by overriding variables on a subtree, toggled by one class.
- Runtime updates from JS, media queries, and container queries.
- The design-token pattern: primitive → semantic → component, and the "never
  hardcode a primitive" rule.
- `calc()` composition, the `* 1px` pattern, and typed `@property` variables.

Next: [The cascade, deep](12-cascade-deep-dive.md) — origins, importance,
`@layer`, and the keyword quartet (`inherit`/`initial`/`unset`/`revert`).
