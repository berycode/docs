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

In this chapter we follow one stylesheet to the screen: how it reaches the browser,
how a rule is written and read, the three-line cascade that decides which rule wins,
why some styles drift down the tree on their own, and the six honest reasons a style
"doesn't apply." That last question — *why isn't my CSS working?* — is the one
you'll ask yourself roughly once a week for the rest of your career.

## 1.1 How a stylesheet reaches the page

A browser fetches your HTML, finds references to CSS, fetches those too, and builds
a model of the page before painting a single pixel. Nothing is drawn until the style
information has arrived — which is why a slow stylesheet blocks the whole page.
There are four ways to attach CSS, in the order you'll actually use them:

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

Inlining the CSS needed for the first screen — *critical CSS* — means the first
paint doesn't wait on a round trip. You inline the small part and link the rest.

**Inline style — for a single element, one property:**

```html
<p style="color: crimson">Urgent, apparently.</p>
<!-- Output: only this paragraph is crimson; no stylesheet rule reaches it
     without another inline style to fight it. -->
```

**`@import` inside a stylesheet — legal, but it serializes your loads:**

```css
@import url("reset.css");
```

The reason `@import` fell out of favor: the browser has to download `styles.css`
before it even discovers `reset.css`, one wait after another. `<link>` tags in the
HTML let the browser start both downloads at once:

```
<link> in the HTML:            @import inside styles.css:

  styles.css ──┐                 styles.css ──► download ──► parse
  reset.css  ──┤ parallel        reset.css  ◄─────────────── starts here
  fonts.css  ──┘                 fonts.css  ◄─────────────── starts later
```

Rule of thumb: `@import` for bundled things you'll never notice (a font
stylesheet); `<link>` for everything else. A stylesheet can also be scoped to a
medium — `<link rel="stylesheet" href="/print.css" media="print" />` applies only
when the page is printed and doesn't block first paint.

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

1. **The colon separates property from value.** `padding: 1rem;`
2. **The semicolon ends each declaration.** Miss one and the *next* declaration gets
   swallowed: the parser reads until it finds a `;`, so the following declaration
   becomes part of one invalid value, and both are dropped. Most editors will not
   save you here; they'll just let you be wrong.
3. **The braces wrap the block.** Comments are `/* like this */` — there is no `//`
   line comment in CSS. (Not yet, anyway. `//` inside plain CSS is still not shipped
   everywhere; inside Sass/Less it works, which is where the confusion comes from.)

CSS also fails *silently* by design. A declaration it can't parse is discarded, and
execution continues with the next one:

```css
.box {
  colour: red;          /* unknown property — dropped, no warning */
  padding: 1rem         /* no semicolon... */
  border: 4px solid red; /* ...so THIS line is eaten into the value above
                            and both declarations are dropped */
  color: blue;           /* this one still works */
}
```

**Grouping writes one block, many targets.** Commas mean "either of these" — each
part matches, and later scores, independently:

```css
h1, h2, h3 { line-height: 1.2; }
/* Output: identical to writing the block three times, once per selector. */
```

**Nesting is native now.** A rule can contain rules, as long as a nested selector
starts with `&` (the reference to the outer selector):

```css
.card {
  padding: 1rem;
  & .title { font-weight: 700; }     /* same as .card .title */
  &:hover { box-shadow: 0 2px 8px rgb(0 0 0 / 0.15); }
}
/* Output: the card gets a shadow on hover; only its .title turns bold. */
```

Nesting ships in every current browser, but keep it shallow — ten levels deep is
just an unreadable selector with extra whitespace.

## 1.3 The cascade, in three lines

When two rules want to style the same element, CSS doesn't panic — it follows an
order of operations. The compressed version:

1. **Important beats normal.** (`!important` — the grenade; [chapter 12](12-cascade-deep-dive.md))
2. **Specificity beats source order.** A more precise selector wins over a vaguer
   one, no matter where it appears.
3. **Source order breaks ties.** Same specificity? The rule written *later* wins.

That's it. That's the engine. Every "why isn't my CSS working?" mystery resolves to
one of these three lines:

```
        declarations that target one element on one property
                            │
        ┌───────────────────▼────────────────────┐
        │ 1. importance / origin   normal < !important (and author < user < UA) │
        │ 2. specificity           1-0-0 > 0-1-0 > 0-0-1 > 0-0-0              │
        │ 3. source order          the later declaration wins                 │
        └───────────────────┬────────────────────┘
                            │
                    one value survives
```

Source order as the tie-breaker:

```css
p { color: blue; }
p { color: red; }

/* Output: every paragraph is red. Same specificity, later wins. */
```

Specificity beating position:

```css
p { color: blue; }
.intro { color: green; }

/* Output: <p class="intro"> is green: class selector (0-1-0) outranks
   element selector (0-0-1), position irrelevant. */
```

One level up: `#lead { color: purple; }` (1-0-0) beats `.intro`, an inline
`style="color:..."` beats the ID, and `!important` beats the inline style.

Specificity is a score, and each declaration resolves it separately — one rule can
win `color` while another wins `padding`, because they don't compete for the same
property. You'll meet the full scoreboard in [chapter 2](02-selectors.md); for now,
know that a class beats an element, an ID beats a class, and inline style beats all
three. Origins, `!important`, and `@layer` are [chapter 12](12-cascade-deep-dive.md).

## 1.4 Inheritance — the other way styles travel

The cascade isn't the only path. Some properties **inherit**: if you don't set
`color` on a `<p>`, it takes its parent's `color`. This is why setting `color` and
`font-family` on `<body>` styles the entire page — everything descends from it.

Which properties inherit is not guessable intuition; it's a per-property decision
made by the spec:

| Inherit down the tree | Stay put |
| --- | --- |
| `color`, `font-family`, `font-size`, `line-height`, `letter-spacing`, `text-align`, `visibility`, `cursor` | `padding`, `border`, `margin`, `background`, `display`, `width`, `height`, `position` |

Text-ish properties inherit. Box properties don't — imagine if padding leaked into
every child; boxes would inflate forever.

```css
body {
  color: #222;
  font-family: Georgia, serif;
}

/* Output: every element without its own color inherits #222,
   unless it's a link — <a> has its own default color. */
```

That last parenthetical is the first taste of a real-world annoyance: browsers ship
**default styles** (a UA stylesheet) for every element. Your CSS competes with
those defaults; that's what a "reset" or "normalize" stylesheet is about — wiping
the slate before you start. You don't need one to read these docs, but know they
exist.

Every property also accepts four global keywords: `inherit` (take the parent's
value), `initial` (the spec default), `unset` (inherit if the property inherits,
initial if not), and `revert` (roll back to the browser's own default). Chapter 12
covers them properly; the everyday use is one line — `button { font: inherit; }`
gives a form button the page's font instead of the UA's system font.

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

Your rules are parsed into the CSSOM, matched against the DOM, and folded into
computed styles. Only visible nodes make it into the render tree — `display: none`
elements never reach layout at all.

Three consequences worth remembering now:

- **Layout is the expensive part.** Changing a box's size (width, padding,
  position) forces downstream boxes to be re-laid-out. Changing only colors
  (paint) skips that. This is why `transform: translate()` animations are smooth
  and animating `left` is not — [chapter 10](10-motion.md).
- **The browser batches work, then flushes it.** Write a style, then immediately
  *read* a layout value (`element.offsetHeight`), and the browser must run layout on
  the spot to answer truthfully. Do that in a loop and you've created a forced
  reflow — the classic way an animation drops frames.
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

The debug loop that runs all of this down in under a minute: right-click the
element → *Inspect* → read the *Styles* pane top to bottom, noting which rules are
crossed out and why → if nothing is there, your selector didn't match, so check the
DOM for the real class names → if the rule is there but the value looks wrong, the
*Computed* panel shows what survived.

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
  border-style: solid;          /* written LATER — but border-style is a longhand;
                                   it only touches style. Width stays 4px,
                                   color stays crimson, style becomes solid. */
}
```

Shorthands **reset every longhand they cover to its initial value** for the ones
you don't mention. `border: 4px dashed crimson` is really three declarations —
width, style, color — written at once. The nastiest version hides in the one-value
form:

```css
.notice {
  border-top: 2px;   /* looks harmless */
}
/* Output: nothing visible. border-top is shorthand for width/style/color;
   you left style out, so style resets to its initial value — none. */
```

> **A shorthand is a full assignment, not a merge.** Anything it can set, it sets —
> to what you wrote, or to the default if you didn't write it.

The common shorthands and what they quietly rewrite:

| Shorthand | Longhands it writes | Typical footgun |
| --- | --- | --- |
| `border: 2px solid #333` | `border-width`, `border-style`, `border-color` | Omit `style` and you get `none` — no visible border |
| `margin: 1rem 2rem` | all four sides (top/bottom 1rem, left/right 2rem) | No partial form — every call writes every side |
| `background: url(x.png) no-repeat center / cover` | image, position, size, repeat, color | position, repeat, size and color all reset |
| `font: italic bold 1rem/1.5 Georgia, serif` | style, variant, weight, size, line-height, family | Leave `/1.5` off and `font` eats your `line-height`; a `font:` with no size is invalid and dropped |
| `transition: opacity 0.3s` | property, duration, timing, delay | Your earlier `transition-delay` is now `0s` |

Same story for `grid-area`, `animation`, and `overflow`. When in doubt, look up
which longhands a shorthand covers — hover it in the devtools Styles pane and it
expands. Note what is *not* in the `border` family: `border-radius` is separate, so
`border: 4px solid red` leaves your rounded corners alone.

## 1.8 Values: what goes after the colon

A property is only as useful as the values it accepts, and most values fall into
four families.

**Lengths and sizes** are either absolute or relative to something:

| Unit | Relative to | Why you'd pick it |
| --- | --- | --- |
| `px` | nothing | 1px borders, hairlines, shadows |
| `rem` | root `<html>` font-size (usually 16px) | padding and type — scales with the user's font settings |
| `em` | the element's own font-size | `padding: 2em` grows when the text grows |
| `%` | the parent's width/height | `width: 50%` — half of whatever contains it |
| `vw` / `vh` | viewport width / height | `min-height: 100vh` for full-screen sections |
| `ch` | width of the `0` character in the current font | `max-width: 65ch` — a readable line of prose |

**Keywords** are words with fixed meaning: `auto`, `none`, `inherit`, `initial`,
`unset`, `revert`, `normal`. Write a value the property doesn't know and the whole
declaration is dropped — no partial credit.

**Functions** compute a value at style time:

```css
.toolbar {
  width: calc(100% - 2rem);            /* parent width minus gutters */
  gap: clamp(0.5rem, 2vw, 1.5rem);     /* Output: grows with the window, floored
                                          at 0.5rem, capped at 1.5rem */
}
```

`calc()` mixes units as long as the types line up — `calc(100% - 2rem)` is legal,
`calc(100% - 2)` is not. `min()`, `max()`, and `clamp()` do what they say, and
they're how modern CSS makes things fluid without media queries
([chapter 8](08-responsive-design.md)).

**Colors** come in several equivalent syntaxes:

```css
.a { color: #222; }                  /* hex, with optional alpha: #222222cc */
.b { color: rgb(34 34 34 / 0.5); }   /* modern RGB; the / part is alpha */
.c { color: hsl(0 0% 13%); }         /* hue, saturation, lightness */
/* Output: .a and .c are the same near-black; .b is that color at 50%. */
```

Formats, gradients, and contrast math live in
[chapter 04](04-color-and-backgrounds.md). **Time** values (`300ms`, `0.5s`) show
up in transitions — [chapter 10](10-motion.md) — and any property can take
`var(--name)` for a value computed from a custom property —
[chapter 11](11-custom-properties.md).

## Where this shows up in real projects

1. **Landing-page heroes** — the CSS for the first screen gets inlined in a
   `<style>` block so the headline paints before the main stylesheet finishes
   downloading; everything below the fold loads the normal `<link>` way.
2. **Design-system buttons** — one `.btn` class plus modifiers (`.btn-primary`,
   `.btn-lg`) instead of an ID per button, so any button restyles with a class
   rather than a stylesheet edit.
3. **Marketing emails** — many email clients drop or mangle `<style>` blocks, so
   email CSS is inlined declaration by declaration, on every element. It's ugly;
   it's the only way the email looks the same in Outlook.
4. **Bug reports that say "the button is blue on staging"** — open devtools, read
   the Styles pane, see the losing rule crossed out, mystery solved in forty
   seconds. The most common debugging session in front-end work.
5. **Theming** — colors and spacing defined once as custom properties on `:root`
   and read everywhere with `var()`, because custom properties inherit down the
   same tree `color` does ([chapter 11](11-custom-properties.md)).
6. **Dark mode** — a `prefers-color-scheme` block overrides the same properties the
   light theme set; because of the cascade you only rewrite what actually changes.
7. **Print stylesheets** — `media="print"` hides the nav, expands links, and
   drops the sticky footer, without shipping those rules to the screen rendering.
8. **Third-party widgets** — chat bubbles, consent banners, and analytics badges
   use inline styles because they can't rely on your classes or on load order;
   that's exactly why inline style exists as a mechanism.
9. **Utility-class frameworks** — Tailwind-style CSS keeps almost every rule at
   specificity `0-1-0`, so source order alone decides conflicts: the cascade's
   tie-breaker doing all the work, on purpose.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| Edited the CSS and nothing changed | Browsers cache stylesheets hard | Hard-refresh, or disable caching in devtools' Network panel |
| Rule is in the file, element unchanged | Selector typo (`.carrd` vs `card`) — CSS fails silently | Copy the class name from the DOM, paste it into the selector |
| One declaration vanishes, the next too | Missing semicolon swallows the next declaration | Add the `;`; check the line above the broken one first |
| Property ignored entirely | Misspelled property (`colour`) or invalid value (`reddish`) | Unknown declarations are dropped — confirm in the Computed panel |
| Your rule exists but is crossed out in devtools | Higher specificity elsewhere, or an inline style | Raise specificity honestly (a class), or move your rule later |
| Two identical rules, the wrong one wins | Source order — later wins | Move your rule below, or give it a distinguishing class |
| Only one stubborn element ignores you | An inline `style=` attribute on that element | Remove the inline style, or overwrite it with another inline style |
| A border or font property "disappears" | A later shorthand reset the longhands you set | Re-apply with longhands *after* the shorthand, or fix the shorthand |
| The whole rule after a comment is dead | Used `//` — CSS has no line comment | Wrap comments in `/* */` |
| `@import`ed fonts delay first paint | `@import` serializes downloads | Move to a `<link>` in the HTML |

## Practice

Open a scratch HTML file with a heading, a couple of paragraphs, a nav, and a box
with a border. Then:

1. Inspect the main heading. In the Styles pane, find the `color` rule, click the
   color swatch, and drag it around. **Observe:** the page recolors live — no
   reload, because the browser re-runs style recalculation on every change.
2. Find the box's `padding`. Change `16px` to `40px`. **Observe:** everything below
   it moves — that's layout re-running, not just repainting. Then change only the
   background color and compare: nothing below moves.
3. Write a selector like `nav ul li a { color: hotpink; }` and delete the whole
   rule. **Observe:** the page survives — links fall back to inheritance and other
   rules. Specificity is a tie-breaker, not a load-bearing wall.
4. In the Computed panel, search for `display`. **Observe:** the inherited chain —
   you can see which ancestor supplied the value.
5. Put two identical `p { color: blue; }` / `p { color: red; }` rules in your
   stylesheet, then add `<p class="intro">` with `.intro { color: green; }` and
   `<p id="lead">` with `#lead { color: purple; }`. **Observe:** red, then green,
   then purple — the three cascade tiers in one screen.
6. Write `.box { border: 2px solid black; }` and later `.box { border-top: 4px; }`.
   **Observe:** the top border vanishes — `border-top` reset `style` to `none`.
   Now write `border-top: 4px solid black` and watch it come back.
7. Replace your `<link>` with `@import url(...)` inside another stylesheet and watch
   the Network panel's waterfall. **Observe:** the second file starts only after the
   first finishes parsing — the serialized load that made `@import` unpopular.

You just did the entire feedback loop of CSS: **change → recompute → re-layout →
paint.** Everything after this chapter is vocabulary for making that loop do what
you want.

## Questions

1. In one sentence each: what do HTML, CSS, and JavaScript decide about a page?
2. Name the four ways to attach CSS to a page, and the specific reason `@import`
   fell out of favor.
3. State the cascade's three tie-breakers in the order they're applied.
4. Why does `body { color: #222; }` style nearly the whole page while
   `body { padding: 2rem; }` doesn't push the children down?
5. List four of the six reasons a rule might not apply, with a one-line example of
   each.
6. What does a shorthand do to the longhands it covers that you didn't mention?
   Show the trap in `border-top: 2px`.
7. What is a computed style, and where do you look to see one?

## Answers

1. **HTML** gives elements meaning and structure (what things are), **CSS** decides
   how those elements look and lay out (what things look like), **JavaScript**
   reacts to events and changes the document over time (what things do).

2. External file via `<link>` (the normal way), a `<style>` block (one-off pages
   and critical CSS), an inline `style="..."` attribute (one element), and
   `@import`. `@import` serializes loading — the browser must parse the importing
   file before it learns the imported one exists, while `<link>` tags in the HTML
   start in parallel:

   ```html
   <link rel="stylesheet" href="/reset.css" />
   <link rel="stylesheet" href="/styles.css" />
   <!-- Output: both downloads start together; no waterfall. -->
   ```

3. (1) Importance/origin — `!important` beats normal, and origins rank underneath
   (user-agent < user < author, flipped by importance; chapter 12 covers it).
   (2) Specificity — the more precise selector wins regardless of position.
   (3) Source order — at equal specificity, the declaration written later wins:

   ```css
   p { color: blue; }
   p { color: red; }
   /* Output: red — step 3 settled it. */
   ```

4. `color` inherits, so `<body>`'s value travels to every descendant that doesn't
   set its own. `padding` doesn't inherit — it's a box property that affects only
   the element it's written on. `body`'s padding moves `body`'s content box;
   children would need their own.

5. Four of the six: **selector typo** (`.carrd` vs `class="card"` — silent no-op);
   **property/value typo** (`colour: red` — dropped); **specificity loss** (an ID
   or inline style outranks your class); **source order loss** (same score, your
   rule came first). The other two: you styled the wrong element (framework
   wrappers), and a shorthand reset a longhand.

6. A shorthand is a full assignment, not a merge — every longhand it can set gets a
   value: yours, or the initial one. `border-top: 2px` sets width, resets style to
   its initial value (`none`), so no border is drawn at all:

   ```css
   .box { border-top: 2px; }
   /* Output: invisible — style is none. */
   .box { border-top: 2px solid black; }
   /* Output: a visible 2px black line. */
   ```

7. A computed style is the final value of each property *after* the cascade,
   inheritance, and unit conversion (`1rem` → `16px`, `body`'s color inherited into
   a paragraph). See it in devtools: select an element, open **Computed** — the
   Styles pane shows what was written, Computed shows what survived.

## What you know now

- Where stylesheets come from, which attachment method to use, and why `@import`
  serializes loading.
- How to read a rule as a sentence, why missing semicolons eat declarations, and
  that invalid declarations are dropped silently.
- The cascade in three lines: important → specificity → source order.
- Inheritance vs. the cascade, and why `body { color }` styles the world while
  `body { padding }` doesn't.
- The render pipeline, and why layout costs more than paint.
- The six real reasons a style "doesn't apply," and the devtools loop that finds
  them.
- Shorthands assign; they don't merge.
- The four families of values: lengths, keywords, functions, colors.

Next: [Selectors](02-selectors.md) — pointing at exactly the elements you mean,
and the scoreboard that decides which rule wins when you point twice.
