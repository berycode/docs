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

In this chapter we build the model that turns "my CSS doesn't apply" from a
guessing game into a procedure: where a declaration comes from, which layer it
lives in, how hard it fights, and which way the text runs. Keep those four
questions in order — origin, layer, specificity, axis — and most styling
mysteries fall out in a few clicks of devtools.

## 12.1 Origins: where a declaration comes from

Every declaration has an **origin**, and origin beats specificity:

```
Most important ────────────────────────────► least important

1. User-agent !important     (browser's forced styles)
2. User !important           (the reader's stylesheet, e.g. "make text bigger")
3. Author !important         (your !important)
4. Animation                 (@keyframes — beats normal rules, loses to !important)
5. Author normal             (your stylesheet)          ┐ the normal
6. User normal               (reader overrides)         ┘ middle ground
7. User-agent normal         (browser defaults)
```

That fourth rung is the one most diagrams leave out, and it explains a
confusing day you will eventually have: a running `@keyframes` animation
overrides your carefully-targeted normal rule, no matter how specific the
selector is. Animations sit above normal author declarations and below
`!important` ones.

Where each origin actually comes from:

| Origin | Who writes it | Typical example |
| --- | --- | --- |
| User-agent | The browser's default stylesheet | `a { color: blue }`, `h1 { font-size: 2em }` |
| User | The reader: browser settings, a user stylesheet, an extension | minimum font size, forced colors, reader-mode fonts |
| Author | You: stylesheets and inline `style=""` attributes | everything you have ever written |
| Animation | A running `@keyframes` | a `pulse` animation mid-flight |

The practical takeaways:

- **A reader's accessibility stylesheet can beat your `!important`.** If a user
  sets "minimum font size" or a forced-colors mode, your styles yield. That's
  a feature — don't fight it.
- **Between normal declarations, your author styles beat the UA's defaults**
  (which is why you barely notice the origin system at all).
- **`!important` reverses the order *within* origin**: your `!important` beats
  your normal rules, and the reader's `!important` beats yours.
- **Animations beat your normal rules but lose to `!important`.** If a
  keyframe is winning a fight it shouldn't, stop the animation
  (`animation: none`) rather than escalating the selector.

One wrinkle inside author normal: an inline `style=""` attribute beats any
selector-based normal declaration — same origin, top of the normal pile. Any
`!important` in a stylesheet still beats it, which is the escape hatch when a
generated page ships inline styles you don't control.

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
   widget, inline style in generated markup):

   ```css
   /* you don't own .promo-vendor's markup — this is the right tool */
   .promo-vendor p { margin-top: 0 !important; }
   /* Output: vendor paragraphs stop leaking 1em margins, today, not next sprint */
   ```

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
And a [custom property](11-custom-properties.md) with `!important` wins its name
in every `var()` use — which is also why a JS `setProperty("--brand", "crimson")`
silently does nothing when the stylesheet declared `--brand: gold !important`.
The flag applies per origin, per declaration, per property name. Nothing more
grand than that.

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
once; blocks later in the file attach to those names. Think of the priority as
a stack, with unlayered CSS sitting on top:

```
higher priority  (normal declarations)
▲
 │  unlayered   — no @layer block; the implicit last layer
 │  utilities   — @layer utilities
 │  components  — @layer components
 │  base        — @layer base
 │  reset       — @layer reset
 ▼
lower priority
```

Properties outside any layer (unlayered styles) act like the *highest-priority
normal layer* — unlayered beats layered. That's deliberate: a quick `style.css`
without layers overrides a layered system.

And here is the whole cascade pipeline, with this chapter's two stages in
place:

```
which declaration wins?  (ask in order, stop at the first difference)

 1. origin + importance   the ladder in §12.1 — !important flips it
 2. cascade layer         later layer wins; unlayered = last layer   ← this section
 3. specificity           only compares within the same layer        ← chapter 2, §2.6
 4. order of appearance   the last one written wins
```

**Why this matters:** specificity stops being a ranking system and becomes a
*within-layer* detail. Your utility layer can be full of one-class selectors
that always win — no `!important` anywhere.

Layer rules:

- Layers are ordered by first appearance (or the explicit statement above).
  Declare the statement once, at the top, before any blocks — the order stays
  visible in a single line instead of being inferred from file order.
- **Nested `@layer` rules** work and keep component styles namespaced: a
  `@layer card { }` written inside `@layer components` becomes
  `components.card`.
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

The same thing as a decision path:

```
which question are you asking?
├─ "be like my parent" ────────────────────────────────▶ inherit
├─ "the spec default, ignore everything" ──────────────▶ initial
├─ "as if my declaration never existed" ───────────────▶ unset
│      ├─ property inherits (color)? ─────▶ parent's value   (= inherit)
│      └─ property doesn't (padding)? ────▶ spec default     (= initial)
└─ "roll back to before my stylesheet/layer"
       ├─ revert        → previous origin (usually the browser's default)
       └─ revert-layer  → previous @layer
```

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

Logical properties name their axes instead of the compass:

```
              block axis (vertical in horizontal writing modes)
                   ▲
                   │  ┌──────────────────────────────────┐
                   │  │ start ──────────────────────▶ end │  inline axis
                   │  │ text runs along the inline axis   │  (left→right in LTR,
                   │  └──────────────────────────────────┘   right→left in RTL)
                   ▼
```

| Physical | Logical | Follows |
| --- | --- | --- |
| `margin-top` | `margin-block-start` | block axis |
| `margin-left` | `margin-inline-start` | inline axis |
| `padding-top` | `padding-block-start` | block axis |
| `width` | `inline-size` | inline axis |
| `height` | `block-size` | block axis |
| `top` / `bottom` | `inset-block-start` / `-end` | block axis |
| `left` / `right` | `inset-inline-start` / `-end` | inline axis |
| `text-align: left` | `text-align: start` | inline axis |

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
/* Output: sidebar indents from whichever side the writing direction starts on */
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
   unknown properties). A struck-through line means the declaration *exists* and
   lost — read the winning rule right below it. If nothing is struck through,
   your rule never matched: check the selector first, always.
2. **Which origin?** Is a reader stylesheet or extension overriding you?
   (Check with `revert` temporarily, or disable extensions.) If a style
   survives in one browser profile but not another, this is almost always the
   answer.
3. **Which layer?** `@layer` names show in the Styles pane; confirm the order
   statement exists and is what you think. If the pane shows no layers at all,
   everything is unlayered and the fight is happening at steps 3 and 4 below.
4. **What's the computed value?** Computed panel → the truth after cascade,
   inheritance, and unit conversion. Compare it with what you *thought* you
   wrote — the gap is the bug.
5. **Is it inheritance?** If the *parent* has no value to give, `inherit` yields
   the initial value — check the whole chain, not just the element.
6. **Is it a shorthand reset?** [Chapter 1, §1.7](01-what-css-actually-does.md) —
   the property you set may be getting clobbered by a shorthand written later.

## Where this shows up in real projects

1. **Layered design systems.** `reset → base → components → utilities` is how
   Tailwind and most component libraries organize generated CSS — the pattern
   in §12.3 is reading their source, not a toy example.
2. **Utility CSS without `!important`.** Utilities live in the last layer, so
   one-class selectors beat three-class component rules without a single
   escalation flag.
3. **Accessibility overrides.** Users who set minimum font size or forced
   colors write a user-origin stylesheet; knowing your `!important` still loses
   to it keeps you from filing bugs against browser behavior.
4. **Legacy Bootstrap-era codebases.** Old CSS is full of `!important` from the
   specificity arms race. Knowing *why* it's there tells you whether to strip it
   (once layers are in place) or leave it alone.
5. **Third-party widgets and ads.** When you can't edit the markup, an
   `!important` on a selector you control is the sanctioned emergency fix.
6. **RTL localization.** Products shipped in Arabic or Hebrew rewrite every
   `margin-left` unless the codebase already speaks logical properties.
7. **Component libraries.** Base styles must be overridable by the app that
   embeds them — that's a layering problem, and `@layer` is the answer.
8. **"CSS doesn't apply" tickets.** §12.6 is the triage procedure; it converts
   a half-day of blind edits into a five-minute walk.
9. **Reader preferences and extensions.** `revert` respects a reader's own
   stylesheet; `unset` silently deletes it. Reset code makes this choice for
   every user.
10. **Print styles and browser defaults.** Print origin rules, UA defaults for
    form controls, and your overrides all land in the same ladder — the table in
    §12.1 tells you who wins before you write the rule.

## Common mistakes

| Symptom | Why | Fix |
| --- | --- | --- |
| Every fix needs a bigger `!important` | You're fighting a specificity war that `!important` only escalates | Fix structurally: move rules down, add a class, `:where()` for zero-specificity bases, `@layer` for ordering |
| A utility class loses to a component rule | Same layer → specificity decides, and `.card .btn` beats `.mt-0` | Put utilities in the last layer; later layer wins with no `!important` |
| Your reset wipes out the reader's font size or forced colors | `unset`/`initial` steamroll the previous origin | Use `revert` — it rolls back to what the user's origin said |
| `revert` shows the browser's default, not the parent's color | `revert` answers "what did my origin say", not "what does my parent say" | If you want the parent's value, that's `inherit` — see the decision path in §12.4 |
| Utilities apply in the wrong order relative to components | Layer order came from first appearance; the order statement is missing or wrong | Declare `@layer reset, base, components, utilities;` once, before any blocks |
| A longhand you set keeps disappearing | A shorthand written later resets it — [chapter 1, §1.7](01-what-css-actually-does.md) | Put longhands after the shorthands, or split the shorthand apart |
| Inline `style=""` beats your best selector | Inline styles sit above any normal author selector | `!important` beats inline — or remove the attribute, or restructure |
| A sidebar lands on the wrong side under `dir="rtl"` | Physical properties don't follow the writing direction | Switch to `margin-inline-*`, `inset-*`, `text-align: start` |
| JS `setProperty("--brand", …)` does nothing | The stylesheet declared `--brand: … !important`, which wins over the normal inline write | Drop the flag from the token, or pass `"important"` as `setProperty`'s third argument |
| Your keyframe ignores even a high-specificity rule | The animation origin sits above normal author declarations | Stop the animation (`animation: none`) or change the keyframes; `!important` beats it, but only reach for that deliberately |

## Practice

1. Build the four-layer example from §12.3. Add a high-specificity selector in
   `base` (say `#page .card { padding: 2rem; }`) and a one-class utility in
   `utilities` — observe the utility win with no `!important`, and confirm in
   the Styles pane that the layers are named and ordered as you declared.
2. Demonstrate the origin order: add `p { color: red !important; }` to your
   page, then use devtools' *emulate user stylesheet* (or a browser extension)
   with `p { color: blue; }` — observe red still winning, because author
   `!important` outranks user normal. Change the user rule to `!important` and
   observe blue take over.
3. On an `<a>` inside a container with a `color`, apply `inherit`, `initial`,
   `unset`, and `revert` one at a time and record the result. Expect: inherit →
   the container's color, initial → the spec default (usually black), unset →
   the container's color again (`color` inherits), revert → the UA's blue.
   Build the decision table yourself.
4. Translate a physical-property stylesheet to logical properties, then flip
   `dir="rtl"` on the page and watch everything land correctly with zero
   changes. Note which three declarations were the ones you'd have forgotten.
5. Debug a planted bug: give `.card` a rule, then add `#page .card` later —
   find which one wins and *why*, using only devtools' Styles pane. Write down
   the specificity scores before you click anything.
6. Compare `button { all: revert; }` with `button { all: initial; }`. Observe:
   revert returns the UA's button chrome (and would respect a reader's own
   button styles), initial flattens it to spec defaults — a plain black-on-white
   box.
7. Plant a layer bug: write `@layer` blocks in the order utilities, components,
   base, reset — with no order statement — and watch the first-appearance order
   decide the winners. Add the statement `@layer reset, base, components,
   utilities;` at the top and observe every winner flip.
8. Animate `background-color` with `@keyframes`, then add a high-specificity
   normal rule changing the same property. Observe the animation winning anyway;
   then add `animation: none` (or an `!important` declaration) and observe the
   rule take over.

## Questions

1. Put these origins in priority order: author normal, user important,
   user-agent normal, author important, animation.
2. What does `!important` actually flip, and what are its three legitimate
   uses?
3. Where do unlayered styles sit relative to `@layer` blocks, and why is that
   deliberate?
4. On an `<a>` with a blue underlined UA default, what does `unset` produce and
   what does `revert` produce? Why do they differ?
5. What question does `revert-layer` answer that `revert` doesn't?
6. Why should new code default to logical properties? What changes when
   `dir="rtl"` flips?
7. Name the first three steps of the cascade-debugging procedure, in order.

## Answers

1. **Origin order** (most important first):

   ```
   User important        ← the reader outranks everything you write
   Author important      ← your !important
   Animation             ← running @keyframes
   Author normal         ← your ordinary rules
   User-agent normal     ← browser defaults
   ```

   User `!important` sits above author `!important` (readers outrank authors);
   animation beats normal author rules but loses to any `!important`.

2. **`!important` flips a declaration into the important half of its origin**,
   where origin order runs backwards. Legitimate uses: utility classes that must
   always win, reader/accessibility styles, and emergency fixes on selectors you
   don't own.

   ```css
   .mt-0 { margin-top: 0 !important; }   /* Output: beats any component margin */
   ```

3. **Unlayered styles behave like a final, highest-priority normal layer** —
   unlayered beats layered. That's deliberate: a quick stylesheet dropped into a
   layered system should override it without you having to learn the layer
   names first.

   ```css
   @layer components { .btn { background: gold; } }
   .btn { background: crimson; }   /* Output: crimson — unlayered wins, any specificity */
   ```

4. **`unset` vs `revert` on an `<a>`:** `color` inherits, so `unset` gives the
   parent's color (often black); `text-decoration` doesn't inherit, so `unset`
   gives the spec default (`none`). `revert` gives the UA's values for both —
   blue and underline — because it rolls back to the previous origin.

   ```css
   a { color: unset; }            /* Output: parent's color */
   a { color: revert; }           /* Output: UA blue */
   a { text-decoration: unset; }  /* Output: none */
   a { text-decoration: revert; } /* Output: underline */
   ```

5. **`revert-layer` rolls back to the previous `@layer`** instead of the
   previous origin — inside a layered system, it says "let the layer below me
   show through," which `revert` (an origin question) cannot express.

   ```css
   @layer components {
     .card { padding: revert-layer; }   /* Output: whatever base/lower layers set */
   }
   ```

6. **Logical properties follow the writing direction**, so `dir="rtl"` re-flips
   them for free. Physical names freeze the compass position; RTL support then
   means rewriting every margin, inset, and text alignment.

   ```html
   <div dir="rtl" style="margin-inline-start: 1rem">
     <!-- Output: 1rem gap on the RIGHT — inline-start in RTL is the right side -->
   </div>
   ```

7. **The first three steps:** (1) is the declaration even there — look for
   struck-through rules in the Styles pane; (2) which origin — reader stylesheet
   or extension; (3) which layer — names and order statement in the pane. Only
   after those do specificity and source order matter.

   ```
   struck-through? ──yes──▶ it lost: read the winning rule below it
        │ no
        ▼
   origin overridden? ──yes──▶ disable the extension / test with revert
        │ no
        ▼
   layer order as declared? ──no──▶ fix the @layer statement
   ```

## What you know now

- The origin hierarchy behind the three-line cascade — and why reader
  `!important` beats yours, with the animation rung most diagrams omit.
- `!important` as a tool with a narrow legitimate range (and its replacement:
  `@layer`).
- Layered stylesheets: `reset → base → components → utilities`, ordering
  without specificity inflation — and the four-stage pipeline: origin → layer →
  specificity → order.
- `inherit` / `initial` / `unset` / `revert` — which question each answers.
- Logical properties as the RTL-safe default, and a six-step cascade-debugging
  procedure.

That's the whole language — foundations, selection, boxes, color, type, the two
layout engines, responsiveness, position, motion, variables, and the cascade
itself. What's left is practice: build things, break them deliberately, and
read other people's CSS with devtools open. When something paints wrong, run
the four questions in order — which origin, which layer, which specificity,
which axis — and the fix usually stops being a mystery. The floor goes deeper
(containment, view transitions, anchor positioning, subgrid), but everything
above is the ground everyone stands on.
