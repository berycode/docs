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

In this chapter we walk through the whole life of a custom property: declaring
it, reading it, scoping it to a subtree, updating it while the page is running,
and organizing a few dozen of them into a design system that survives contact
with a real team. We also meet the trap that catches everyone once — a typo
that silently *resets* a property instead of falling back — and the `* 1px`
trick that turns bare numbers into lengths. If you have ever re-themed a site
by editing forty selectors, this chapter is the fix.

## 11.1 Declaring and using

1. **Declare with `--`, read with `var()`.** The prefix is mandatory — `--` is
   what makes it a custom property (not `@variable` or `$var` — those are
   preprocessor syntax, and this chapter is plain CSS).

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
   ```html
   <button class="button">Save</button>
   <!-- Output: gold background, 8px corners, 8px padding top and bottom -->
   ```

2. **Custom properties inherit.** Declared on `:root`, every element sees them —
   which is why the convention is to define the design system on `:root`.
   Inheritance follows the element tree, not your file: a token declared on
   `.sidebar` reaches `.sidebar .nav-link`, and nothing outside that subtree
   ever sees it.

   ```css
   :root { --brand: gold; }
   .sidebar { --brand: crimson; }           /* scoped override */
   .nav-link { color: var(--brand); }
   ```
   ```html
   <a class="nav-link">Home</a>
   <!-- Output: gold — nearest ancestor definition is :root -->

   <div class="sidebar"><a class="nav-link">Home</a></div>
   <!-- Output: crimson — .sidebar re-declared the token for its subtree -->
   ```

3. **`var()` is a text substitution, not a value.** The browser replaces the
   `var()` with the *token* at computed-value time. This has a subtle
   consequence: a custom property can hold *anything* — a full declaration, a
   partial value:

   ```css
   :root { --shadow: 0 4px 12px rgb(0 0 0 / 0.15); }
   .card { box-shadow: var(--shadow); }        /* works — three tokens */
   /* Output: card gets 0 4px 12px rgba(0,0,0,0.15) */
   ```

   Because the value is a token stream, math inside it waits until it lands in
   a real property: `--gap: calc(16px * 2)` stores the expression, and it is
   evaluated wherever it ends up. It also means a custom property is *not*
   type-checked on its own — `--brand: 12px` is perfectly legal until some
   declaration tries to use it as a color.

4. **Names are case-sensitive.** `--Brand` and `--brand` are two different
   properties. A mismatch is not reported as an error anywhere; the reference
   is simply undefined, which walks you straight into the trap below.

5. **Fallbacks** are the second argument: `var(--missing, 1rem)`. The fallback
   can be another `var()` chain. Note it's only used when the property is *not
   defined* — not when it's invalid.

   ```css
   :root { --space-md: 0.5rem; }
   .box {
     margin: var(--space-lg, var(--space-md, 1rem));
     /* --space-lg is unset → tries --space-md → 0.5rem */
     /* Output: 8px margins */
   }
   ```

6. **`var()` has a short reach.** It works in property values and in
   declarations inside `@media`/`@container` *blocks*, but not in selectors,
   and not in at-rule preludes:

   ```css
   :root { --gap: 16px; }
   /* does NOT work — conditions are parsed before custom properties resolve */
   @media (min-width: var(--gap)) { .card { padding: 8px; } }

   /* DOES work — re-declare the token inside the block instead */
   @media (min-width: 900px) { :root { --gap: 24px; } }
   ```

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
falls back to the *default*. In that second example, above 900px the card's
padding does not stay `16px` — it becomes `0`, because `padding` is not an
inherited property and `0` is its initial value. Devtools shows these
declarations struck through — go looking for struck-through rules when a style
mysteriously reverts.

Three corollaries to keep in your pocket:

- The fallback only rescues a *missing name*. If the name exists but the
  substituted value makes the declaration invalid (a length where a color is
  expected), no fallback runs — the same unset rule applies.
- Shorthands die as a whole. If substitution poisons `margin: var(--m)`, every
  longhand that shorthand sets resets to its unset value, not just the one you
  were thinking about.
- The reset direction depends on the property, which is why the symptom looks
  random: `color` jumps to the inherited value, `padding` jumps to `0`,
  `border` renders nothing at all.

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
(`:root` is just the `<html>` element as a pseudo-class — same element as an
`html` selector, but specificity `0-1-0` instead of `0-0-1`, so a stray `html {}`
rule loses the tie.) Scoped overrides work the same way — override a variable on
a subtree:

```css
.dark {
  --color-ink: #f0f0f0;
  --color-paper: #161616;
  --shadow: 0 4px 12px rgb(0 0 0 / 0.5);
}
```

Every element inside `.dark` now uses the dark values — **no selector-by-selector
dark mode needed.** This is the killer feature: *theme by swapping variables, not
by re-declaring styles.* Each element resolves a token against its nearest
ancestor that declared it, so the boundary of the override is exactly the
boundary of the class:

```
:root { --color-ink: #1a1a1a; --color-paper: #fdf6e3; }
   │  inherit — everything downstream sees these values
   ├── body     → background: var(--color-paper) = #fdf6e3
   ├── .card    → color: var(--color-ink)        = #1a1a1a
   └── <div class="dark"> re-declares the same names
          │  descendants resolve against .dark, not :root
          ├── p     → color: var(--color-ink)      = #f0f0f0
          └── .card → background: var(--color-paper) = #161616
```

The whole dark theme in one rule:

```css
.dark {
  --color-ink: #f0f0f0;
  --color-paper: #161616;
}
body { background: var(--color-paper); color: var(--color-ink); }
/* Output: page is #161616 with #f0f0f0 text once .dark is on <html> */
```

A theme toggle in JavaScript is then literally one class:

```js
document.documentElement.classList.toggle("dark");
```

Two practical notes on placement:

- **Responsive tokens get re-declared, not read.** You can't test a variable in
  a media query condition (§11.1), so the pattern is to redefine the token
  inside the block — every usage updates at once, no component touched.
- **Components can expose their own tokens.** A card that wants its container to
  tune padding writes `padding: var(--card-pad, 1rem)` and ships a default.
  Parent sets `--card-pad`, child picks it up through inheritance.

## 11.3 Runtime and interactivity

Custom properties update live — from media queries, from JavaScript, from
container queries:

```css
@media (prefers-color-scheme: dark) {
  :root { --color-ink: #eee; --color-paper: #111; }
}
/* Output: system dark mode flips the whole palette with zero selectors */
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
/* Output: cards in narrow hosts get 12px padding, wide hosts keep the default */
```

If you pair a JS toggle with the `prefers-color-scheme` query above, put the
manual override after the media query (or give it higher specificity), so the
user's explicit choice beats the operating system's default instead of the
other way round.

**What's different from a preprocessor variable?** `$gap` in Sass or Less is
text at build time: one value, one place, frozen when the file compiles. A
custom property is a *computed style* — it exists per element, it changes when
the environment changes, and JavaScript can rewrite it after the page has
loaded. That is the whole difference, and it's why theming moved from
build-time mixins to plain CSS.

**CSS-only tricks** fall out of this:

```css
/* width-dependent spacing with zero JS */
:root { --pad: clamp(1rem, 4vw, 3rem); }

/* a "scale" token driven by a custom property on a slider input */
input[type="range"] {
  appearance: none;
  height: 4px;
  --value: 50%;
  background: linear-gradient(to right, gold var(--value), #eee var(--value));
}
/* JS updates the token; the track fills live:
   input.addEventListener("input", e =>
     e.target.style.setProperty("--value", e.target.value + "%")); */
/* Output: 50% gold fill, growing as you drag */
```

One caveat: a plain custom property cannot *transition*. Animating a token
requires `@property` registration — §11.5.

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

The flow has one direction — primitives feed semantics, semantics feed usage:

```
 primitive (raw palette)     semantic (intent)              usage (components)
 ┌───────────────────┐      ┌───────────────────┐        ┌──────────────────────────┐
 │ --gold-500 ───────┼─────▶│ --color-primary ──┼───────▶│ .btn  { background:       │
 │ --gold-300 ───────┤      │                   │        │         var(--color-primary) }│
 │ --ink-900  ───────┼─────▶│ --color-ink ──────┼───────▶│ .card { color:            │
 └───────────────────┘      └───────────────────┘        │         var(--color-ink) }    │
                            ▲                           └──────────────────────────┘
                            │ re-point one semantic token and every usage below
                            │ follows — no component file changes
                  [data-theme="dark"] { --color-primary: var(--gold-300); }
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
/* Output: <html data-theme="dark"> re-skins every consumer of the
   semantic tokens, with no .dark rules on individual components */
```

(That's an attribute selector doing the switching — [chapter 2](02-selectors.md)
covered them.)

> **The discipline that makes this work:** components must never hardcode a
> primitive. `background: var(--gold-500)` in a button is a future bug —
> `var(--color-primary)` is the contract.

## 11.5 Math with `calc()` — and the `--var * 1px` trick

Custom properties hold *tokens*, so they compose in `calc()`:

```css
--space-unit: 4px;
margin: calc(var(--space-unit) * 3);        /* 12px */
/* Output: 12px margin */
```

The classic unitless-number pattern:

```css
:root { --border-w: 3; }
.card {
  border: calc(var(--border-w) * 1px) solid var(--color-ink);
  /* now --border-w can be driven by JS or a query with pure numbers */
}
/* Output: 3px solid border; set --border-w to 7 and it becomes 7px */
```

(`border: var(--border-w) solid black` would fail — you can't put a bare `3`
where a length is expected. The declaration goes invalid at computed-value time
and you get *no border at all*, because `border-style` resets to its initial
`none`. The `* 1px` converts.)

You can also *compose* variables:

```css
--shadow-hard: 4px 4px 0 var(--color-ink);
.card { box-shadow: var(--shadow-hard); }
.card:hover { box-shadow: 6px 6px 0 var(--color-ink); }  /* one token, bigger */
/* Output: hard shadow grows 4px → 6px on hover; token still in one place */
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
/* Output: a ring filled to 270°, easing to any new --progress value */
```

Without `@property`, `--progress` is an untyped string and can't interpolate.
Typed custom properties are how you animate gradient stops and similar
previously-impossible things. What registration buys you:

| | unregistered custom property | registered with `@property` |
| --- | --- | --- |
| value | any token stream, never checked | must match `syntax` or it's invalid |
| transitions/animations | cannot interpolate — jumps | interpolates smoothly |
| `inherits` | always inherits | your choice (`false` here) |
| initial value | guaranteed-invalid (so `var()` falls back or fails) | whatever `initial-value` says |

Registration is global and happens once per name, at the top level of any
stylesheet — before the rules that use it.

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

| Convention | Example tokens | Typical home |
| --- | --- | --- |
| Tiered / layered | `--color-primary`, `--font-size-body`, `--space-md` | design systems, component libraries |
| Shorthand-first | `--bg-primary`, `--text-muted`, `--radius-lg` | utility-heavy CSS, Tailwind-adjacent setups |

Neither is more correct. The tiered style reads better when a token name has to
stand alone in a design review; the shorthand style reads better when you're
scanning a component for `--bg-*` at speed. Pick one for the project and treat
it as law.

Conventions worth adopting:

- **Group by prefix**: `--color-*`, `--space-*`, `--font-*`, `--z-*`, `--ease-*`.
- **Semantic over literal**: `--color-danger` beats `--color-red-500` at usage
  sites (the primitive can still exist for mixing).
- **Keep the scale short**: five spacing steps beat fourteen. Tokens are
  decisions — every token you add is a decision everyone must now make.
- **Reserve `--` + `kebab-case`** everywhere (the only legal syntax anyway).

## Where this shows up in real projects

1. **Design systems.** A `tokens.css` of primitives and semantics is shipped as
   its own package, consumed by the app, the docs site, and the component
   library — one file, every surface themed.
2. **Dark-mode toggles.** One class or `data-theme` attribute on `<html>`,
   zero component selectors rewritten. The toggle button is one line of JS.
3. **White-label and multi-brand products.** Each tenant gets a different
   assignment of the same semantic names; the components are byte-identical
   across brands.
4. **Component libraries with knobs.** A chart exposes `--series-1` …
   `--series-5`, a modal exposes `--modal-width`. Consumers theme through the
   documented tokens instead of fighting selectors.
5. **Density settings.** "Compact" and "comfortable" modes re-declare
   `--space-*` on a wrapper — the whole UI tightens without a second
   stylesheet.
6. **Charts and SVG.** `stroke: var(--series-2)` and `fill: var(--color-danger)`
   let a visualization inherit the page theme instead of hardcoding hex codes.
7. **Container-aware components.** A card that re-declares `--card-pad` inside
   a `@container` block gets denser in tight layouts, on its own.
8. **Runtime settings panels.** Font-size pickers, corner-radius sliders, theme
   previews — JS writes tokens with `setProperty` and the page re-renders.
9. **CSS-only widgets.** Progress fills, range-input tracks, scroll-linked
   indicators — a token plus `calc()` is often enough, no framework.
10. **Re-skinning third-party embeds.** Wrap an iframe's sibling markup or a
    widget in a container that re-declares tokens; the embed's own CSS never
    changes.

## Common mistakes

| Symptom | Why | Fix |
| --- | --- | --- |
| A property resets to its default (or jumps to an inherited value) instead of keeping the previous rule | **Invalid-at-computed-value trap**: `var()` with no fallback + undefined name → declaration treated as `unset` | Check spelling and case of the token; add a fallback; hunt the struck-through declaration in devtools |
| Your fallback never seems to run | Fallbacks are only used when the *name* is missing — if the name exists but its value is wrong for the property, the fallback is skipped | Fix the token's value (or the property it feeds), not the reference |
| `border: var(--bw) solid black` renders nothing with `--bw: 3` | A bare number can't substitute for a length → invalid at computed-value → `border-style` falls back to `none` | `border: calc(var(--bw) * 1px) solid black` |
| `var()` inside an `@media (...)` condition is ignored | Variables can't be read in at-rule preludes — they're parsed before custom properties resolve | Re-declare the token inside the media query block |
| One component ignores the dark theme | It hardcodes a primitive (`var(--gold-500)`) or sets the token on `:root` instead of accepting an override | Reference semantic tokens only; check devtools' Computed panel to see which definition won |
| `transition: --progress 400ms` does nothing — the ring jumps | Unregistered custom properties are untyped token streams; they cannot interpolate | Register the name with `@property` first |
| A token written with different capitalisation (`--Brand` vs `--brand`) never takes effect | Custom property names are case-sensitive, and nothing ever reports the mismatch as a typo | Search the codebase for the exact name; keep naming uniform |
| `var()` works in Chrome but the email looks unstyled in Outlook desktop | Outlook's Word rendering engine doesn't support custom properties at all | For email, inline values at build time with a tool — tokens are a web-CSS feature |

## Practice

1. Move a project's five most-used values into `:root` variables and replace
   their usages. Change one variable and watch the whole page update. Count how
   many selectors you *didn't* have to touch — that number is the point.
2. Build a dark theme purely by overriding variables on `.dark` — zero changes
   to component selectors. Toggle the class in devtools' console and confirm
   with the Computed panel that a nested element resolves the overridden token.
3. Reproduce the invalid-at-computed-value trap: reference a misspelled
   variable in a media query and observe the property *resetting* rather than
   falling back. Before you open devtools, predict the value: is `padding`
   inherited? Write down your answer, then find the struck-through declaration
   and check.
4. Do the `--border-w * 1px` trick, then drive `--border-w` from a range input
   with JS. Watch the border thicken live. Then break it on purpose — put the
   bare number back — and confirm the border disappears entirely.
5. Animate a conic-gradient progress ring with `@property --progress`. Then
   try it *without* `@property` and watch it fail to interpolate: the value
   jumps instead of easing.
6. Build a two-level token set (primitive → semantic) for a small card
   component. Re-theme by re-pointing only the semantic tokens, then grep your
   CSS for any `var(--gold` usage in a component — there should be none.
7. Give a card-host `container-type: inline-size` and re-declare `--card-pad`
   inside `@container (max-width: 400px)`. Narrow the viewport and widen it
   again: only the cards inside narrow hosts should change.

## Questions

1. Why is the design system conventionally declared on `:root`? What does
   inheritance buy you that per-selector declarations don't?
2. What does `var()` actually do at computed-value time, and why can
   `--shadow: 0 4px 12px rgb(0 0 0 / 0.15)` hold three tokens and still work?
3. Explain the invalid-at-computed-value trap. What value does the property end
   up with, and how is that different from "keep the previous value"?
4. When does a `var()` fallback run, and when does it silently not run?
5. Why does `border: var(--border-w) solid black` fail when `--border-w: 3`,
   and what is the fix?
6. What does `@property` add, and what visibly breaks without it?
7. What is the primitive → semantic rule, and what goes wrong the first time a
   component hardcodes a primitive?

## Answers

1. **Why `:root`.** Custom properties inherit, so one block at the document
   root reaches every element — one place to change, zero selector-by-selector
   updates. `:root` also has higher specificity than a plain `html` selector,
   so it wins ties.

   ```css
   :root { --brand: gold; }
   .button { background: var(--brand); }   /* Output: gold, without .button
                                              ever declaring a color */
   ```

2. **Substitution.** The browser swaps the `var()` for the token stream
   *before* the declaration is parsed as a value — pure text replacement. So a
   multi-token string lands in `box-shadow` exactly as if you'd typed it, and
   the substitution inherits down the tree from wherever the token was defined.

   ```css
   :root { --shadow: 0 4px 12px rgb(0 0 0 / 0.15); }
   .card { box-shadow: var(--shadow); }   /* Output: a real, three-token shadow */
   ```

3. **The trap.** A `var()` pointing at an undefined name with no fallback makes
   the declaration invalid at computed-value time. The property is then treated
   as `unset` — initial value for non-inherited properties (`padding` → `0`),
   inherited value for inherited ones (`color` → parent's color). It never means
   "keep whatever the earlier rule said."

   ```css
   .card { padding: var(--nope); }   /* Output: padding: 0 — not 16px, not
                                        the value from the previous rule */
   ```

4. **Fallbacks.** Only when the named custom property is *not defined* —
   missing entirely, or a name you typo'd. If the name exists but its value
   produces an invalid declaration, the fallback is bypassed and rule 3 applies.

   ```css
   :root { --ok: 1rem; }
   .a { margin: var(--missing, 2rem); }   /* Output: 2rem */
   .b { margin: var(--ok, 2rem); }        /* Output: 1rem — defined, so no fallback */
   .c { color: var(--ok, 2rem); }         /* Output: color unset — 1rem is not a color */
   ```

5. **Bare numbers.** Substitution is textual: `3` lands where a `<length>` is
   required, the declaration is invalid, and `border-style` resets to its
   initial `none` — no border renders. Multiply by `1px` to convert the number
   into a length before it lands.

   ```css
   :root { --border-w: 3; }
   .card { border: calc(var(--border-w) * 1px) solid black; }  /* Output: 3px border */
   ```

6. **`@property`.** It registers a name with a `syntax` type, an
   `initial-value`, and an `inherits` flag. Typed values can be interpolated by
   `transition`/`animation`; unregistered ones are opaque token streams that
   jump between states instead of easing.

   ```css
   @property --progress { syntax: "<number>"; initial-value: 0; inherits: false; }
   .ring { transition: --progress 400ms ease; }   /* Output: smooth fill changes */
   ```

7. **Primitive → semantic.** Components reference intent
   (`--color-primary`), never the raw palette (`--gold-500`). Break the rule
   and the first re-theme — a new brand, dark mode, high contrast — finds every
   hardcoded hex you scattered, and the change becomes a hunt instead of a
   one-line reassignment.

   ```css
   :root { --gold-500: oklch(70% 0.15 85); --color-primary: var(--gold-500); }
   .btn { background: var(--color-primary); }   /* Output: gold today;
                                                   still correct after any re-point */
   ```

## What you know now

- Declaration, inheritance, fallbacks — and the invalid-at-computed-value trap.
- Theming by overriding variables on a subtree, toggled by one class.
- Runtime updates from JS, media queries, and container queries.
- The design-token pattern: primitive → semantic → component, and the "never
  hardcode a primitive" rule.
- `calc()` composition, the `* 1px` pattern, and typed `@property` variables.

Next: [The cascade, deep](12-cascade-deep-dive.md) — origins, importance,
`@layer`, and the keyword quartet (`inherit`/`initial`/`unset`/`revert`).
