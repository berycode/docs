---
layout: default
title: Typography
parent: CSS
nav_order: 5
---

# Typography

Nobody reads a page with bad typography for longer than they have to. In this
chapter we take the four properties that do most of the work — `font-family`,
`font-size`, `font-weight`, `line-height` — and explain what the browser is
actually doing with each one: how a stack resolves left to right, why one form
of `line-height` survives inheritance while another quietly stops scaling, and
how to tell a real bold from a faked one.

Then we follow the web-font pipeline from `@font-face` through `font-display`
to subsetting, look at the properties that have a reputation for lying
(`vertical-align`, `text-align`, `letter-spacing`), and build a modular type
scale with custom properties. You'll finish with a checklist you can run
against any page of prose and exercises that prove each gotcha to yourself, so
the next time text looks wrong you'll know which property is at fault.

## 5.1 The core four

```css
body {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 16px;
  font-weight: 400;
  line-height: 1.6;
}
```

Everything else in typography is refinement layered on those four lines. Each
one has a trap sitting in it, so let's take them one at a time.

**`font-family` is a stack, resolved left to right.** The browser walks the
list and uses the first font that actually exists on the system. That's why you
always end with a generic family (`serif`, `sans-serif`, `monospace`) — the
guaranteed fallback that every OS maps to *something*:

```css
font-family: "Inter", -apple-system, "Segoe UI", Roboto, sans-serif;
/* Output: Inter where installed; Segoe UI on Windows; Roboto on Android;
   the system serif if none of the named fonts exist */
```

Practical rules:

1. **Quote any name with spaces**: `"Segoe UI"`, `"Source Sans 3"`. Names
   without spaces don't need quotes, but quoting is never wrong.
2. **Put the fancy font first, the safe one last.** Systems differ; the stack
   is your portability layer, not a list of your favorites.
3. **Different fonts per language is normal**: `font-family: "Noto Sans",
   "Noto Sans JP", sans-serif;` — the browser falls through *per glyph*, so
   Latin comes from the first font and Japanese from the second. A single font
   rarely covers every script you ship.

**`font-size` — pixels work, but rem is friendlier:**

```css
h1    { font-size: 2rem; }         /* 2× the root size (usually 32px) */
p     { font-size: 1rem; }
small { font-size: 0.875rem; }     /* 14px at default root */
```

Rems scale with the user's browser default font size — an accessibility win —
and make a whole-page font change a one-line edit. (See
[chapter 8](08-responsive-design.md) for fluid sizes with `clamp()`.)

The units you'll actually meet:

| Unit | Relative to | Reach for it when |
|---|---|---|
| `px` | nothing — absolute | you need exact pixel control and accept that user font settings are ignored |
| `rem` | root (`html`) font size | sizes of type, and anything you want to scale with user settings |
| `em` | the element's own *parent* size | compact nested tweaks: `padding: 0.5em` inside a button |
| `ch` | width of the `0` glyph | measuring text columns (`max-width: 65ch`) |
| `%` | parent font size | rarely; behaves like `em` for font-size |

**`line-height` — the property with the biggest payoff per character.** Its
best form is *unitless*:

```css
line-height: 1.6;     /* 160% of the element's own font size — scales anywhere */
line-height: 24px;    /* fixed — now every font-size needs its own value */
line-height: 160%;    /* also works, same idea at declaration time */
```

Unitless wins because it's *relative to the element's own font size* — one
value works from `0.75rem` to `3rem`. A fixed `24px` line-height looks fine
until a heading at `2rem` inherits it and the lines collide. Guidance:

| Context | Unitless `line-height` |
|---|---|
| body prose | 1.5 – 1.7 |
| large headlines | 1.1 – 1.3 |
| UI labels, buttons | 1.2 – 1.4 |
| code blocks | 1.5 |

> **The gotcha:** `line-height` on a parent is inherited as a computed *length*
> in some engines for percentage values, which then fails to scale in children.
> Unitless sidesteps the whole issue — the *number* is what gets inherited, and
> each child recomputes it from its own font size.

**`font-weight` — 400 is normal, 700 is bold; 100–900 are available if the
font ships those weights:**

```css
h1     { font-weight: 800; }
.label { font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; }
```

Two traps:

1. **Faux bold.** Ask for `font-weight: 700` from a font that only has 400 and
   the browser *simulates* bold by smearing the glyphs. It looks bad, and it
   happens silently — nothing in devtools says "this bold is fake". Load the
   real weight (see fonts below).
2. **`b`/`strong` are semantic, not stylistic.** They render bold by default;
   if you un-bold them, screen readers still announce the emphasis. Style
   headings and labels with CSS; keep the tags for meaning.

## 5.2 Getting web fonts in

Modern CSS has two routes: load a file yourself, or ask a service. Self-hosting
is the norm for production — no third-party request, full control over
caching and subsetting:

```css
@font-face {
  font-family: "Inter";
  src: url("/fonts/Inter-var.woff2") format("woff2-variations");
  font-weight: 100 900;          /* this file covers the whole range */
  font-style: normal;
  font-display: swap;            /* render with fallback, swap when ready */
}

body { font-family: "Inter", sans-serif; }
/* Output: body text renders immediately in the fallback font, then in Inter
   once the woff2 arrives */
```

Read that block descriptor by descriptor: `font-family` is the name you'll
reference later (it does *not* have to be the font's real name); `src` points
at the file and tells the browser its format; the `font-weight: 100 900` range
is what makes one variable file satisfy every weight you ask for.

Or the shorthand for a service (Google Fonts gives you a `<link>`; you can also
write `@import` — but remember [chapter 1](01-what-css-actually-does.md):
`@import` serializes loading):

```css
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap");
```

**`font-display: swap` is the important line.** It tells the browser: show the
fallback text immediately, swap in the real font when it loads. The options:

| `font-display` | Before the font arrives | After it arrives |
|---|---|---|
| `swap` | fallback text visible right away (FOUT) | font swaps in, text re-renders |
| `block` | *invisible* text for up to ~3s (FOIT) | font appears |
| `fallback` | invisible for ~3s, then gives up and shows fallback | swaps only if it arrived within the short window |
| `optional` | ~100ms block period, then fallback for good | never swaps — zero layout shift |
| `auto` | browser decides (usually close to `block`) | — |

Almost always `swap`. `block` hides your content on a slow connection;
`swap` causes a brief re-render but never hides a word. If you'd rather lose
the font than shift the layout, `optional` is the deliberate choice.

**Subsetting matters for performance.** A full Latin+CJK font can be several
megabytes. Serve only the characters you need — `unicode-range` inside
`@font-face` tells the browser which file covers which characters, so you can
ship four small files instead of one huge one:

```css
@font-face {
  font-family: "MyFont";
  src: url("/fonts/MyFont-latin.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+2000-206F;  /* Latin + general punctuation */
}
@font-face {
  font-family: "MyFont";
  src: url("/fonts/MyFont-cyrillic.woff2") format("woff2");
  unicode-range: U+0400-045F;               /* Cyrillic block */
}
/* Output: a Latin page downloads ~20KB; only a Cyrillic glyph triggers the
   second file */
```

Or use a service that serves subsets on demand. Related: `<link rel="preload"
as="font" href="..." crossorigin>` pulls the font file ahead of the CSS
parse, which is how you shave the swap delay without giving up `swap`.

## 5.3 The properties that lie

### `vertical-align`

It does **not** vertically center text in a box. It aligns an *inline-level*
box within its line box — which is why `vertical-align: middle` on a div does
nothing (divs are block-level; the property doesn't apply the way you think):

```css
img   { vertical-align: middle; }   /* image sits mid-line — legit use */
td    { vertical-align: top; }      /* table cells — the classic use */
span  { vertical-align: super; }    /* raises text like <sup> */
```

What's actually going on:

```
  one line box, with an image inline among the text:

  ┌──────────────────────────────────────────┐
  │  some text      ▒▒ image ▒▒   more text  │   vertical-align aligns
  │  baseline ────────────────────────────── │   THIS box to the baseline
  └──────────────────────────────────────────┘        of THIS line
       ▲ only inline-level boxes (img, span, td) participate
```

The values it accepts, and what each one means:

| Value | Effect |
|---|---|
| `baseline` | default — the box's bottom sits on the line's baseline |
| `sub` / `super` | subscript / superscript position |
| `top` / `bottom` | align with the top / bottom of the whole *line box* |
| `middle` | midpoint of the box sits on the baseline + half the x-height |
| `text-top` / `text-bottom` | align with the parent's text-top / text-bottom |
| `<length>` / `<percentage>` | raise (positive) or drop (negative) from the baseline |

To center something in a box, you want flexbox or grid:
`display: grid; place-items: center;` ([chapter 6](06-flexbox.md)). That's a
layout question, and `vertical-align` was never a layout property.

### `letter-spacing` and `text-transform`

Small levers, big effect — this is how "eyebrow" labels get their look:

```css
.eyebrow {
  text-transform: uppercase;
  letter-spacing: 0.12em;
  font-size: 0.75rem;
  font-weight: 600;
}
/* Output: SMALL CAPS-LOOKING LABEL, WIDE AND AIRY, ABOVE A HEADING */
```

Letter-spacing applies to the space *after* each glyph — including the last
one, which is why centered text with letter-spacing looks slightly off-center
(a known quirk; the trailing space pushes the visual center left). Nudge with a
negative `margin-inline-end` or accept it. `letter-spacing` also composes:
uppercase letters want more tracking than lowercase, and large display type
usually wants *negative* tracking (`-0.02em`) so the big glyphs don't drift
apart.

### `text-align` vs `display`

`text-align: center` centers *inline content inside a block*. It does nothing
for the block itself (that's `margin: 0 auto` / `margin-inline: auto`) and
nothing for a grid/flex child (that's `justify-content`/`align-items` in
chapters 6–7):

```css
.container { max-width: 60ch; margin-inline: auto; }  /* center the container */
.container > * { text-align: center; }                /* center its text */
/* Output: a 60-character-wide column in the middle of the viewport,
   with every line of text centered inside that column */
```

`6ch`/`60ch` is a nice trick: measure text columns in *characters* — `ch` is
the width of the `0` glyph, and 60–75ch is the readable line-length range. Two
separate centering jobs, two separate properties; mixing them up is the usual
source of "centering doesn't work" bug reports.

## 5.4 Type scale and rhythm

You don't need a tool; you need a ratio. A modular scale multiplies — every
step is the previous step times a fixed number:

```
  ratio 1.25 — each step is 25% bigger than the one below

  step-4  ████████████████████████   2.441rem (39px)   h1
  step-3  ██████████████████         1.953rem (31px)   h2
  step-2  ███████████████            1.563rem (25px)   h3
  step-1  ████████████               1.250rem (20px)   h4
  step-0  ██████████                 1.000rem (16px)   body

  ▲ the staircase is the point: every size is *derived*, none is invented
```

```css
:root {
  --step-0: 1rem;        /* 16px */
  --step-1: 1.25rem;     /* 20px */
  --step-2: 1.563rem;    /* 25px */
  --step-3: 1.953rem;    /* 31px */
  --step-4: 2.441rem;    /* 39px */
}
h1 { font-size: var(--step-4); }
h2 { font-size: var(--step-3); }
h3 { font-size: var(--step-2); }
p  { font-size: var(--step-0); }
```

(Ratio 1.25 — each step is 25% bigger. Ratios between 1.15 and 1.333 all feel
reasonable; 1.15 for dense UI, 1.333 for editorial pages with big headlines.
Pick one and stay with it. Sizes *between* the steps — a `--step-0-5: 1.125rem`
for small print — are fine; what's not fine is inventing a new pixel value
every time you need a size.)

Because the steps live in custom properties, changing the ratio later is one
edit, not forty. That's the whole reason to bother (see
[chapter 11](11-custom-properties.md)).

**Vertical rhythm pairs with it.** Space *between* elements as multiples of
your line-height: `margin-block: 1.5rem` on paragraphs, `3rem` before sections.
The gaps should feel like the text breathes in beats, not random distances.
Consistent spacing is half of "this looks designed."

**Heading defaults:** browsers give every heading a `margin-block-start`/`end`
that doesn't match your line-height rhythm — they're inherited from UA styles
that assumed 1990s typography. Reset them on your headings:

```css
h1, h2, h3, h4 { margin-block: 1.5em 0.5em; }
h1 { margin-block-start: 0; }   /* first heading hugs the top */
/* Output: headings have one consistent, deliberate gap above and below,
   instead of the browser's uneven defaults */
```

## 5.5 A readable-text checklist

Run this on any page of prose:

- [ ] Line length 45–75 characters (`max-width: 65ch`).
- [ ] `line-height` 1.5–1.7 for body, unitless.
- [ ] Real font weights loaded (no faux bold).
- [ ] `font-display: swap` so text never goes invisible.
- [ ] Contrast ≥ 4.5:1 ([chapter 4](04-color-and-backgrounds.md)).
- [ ] Headings have deliberate, consistent margins.
- [ ] Links distinguishable by more than color alone (underline is fine and
      honest).
- [ ] `::selection` doesn't embarrass you (light gold background, dark text —
      browsers let you style it: `::selection { background: gold; }`).
- [ ] Font files are subset — no multi-megabyte CJK download for a Latin page.
- [ ] Form controls inherit type: `input, textarea, button { font: inherit; }`
      (browsers do *not* inherit fonts into controls by default).

## Where this shows up in real projects

1. **Marketing sites** — the hero headline at `--step-4`, an uppercase
   eyebrow above it, body copy capped at `65ch`. Three properties and the page
   reads as designed.
2. **Docs sites** (like this one) — a monospace stack for code, a body sans
   for prose, `line-height: 1.6`, and headings whose margins were reset to
   match the rhythm.
3. **Blog and article layouts** — the modular scale earns its keep: one ratio
   drives h1–h4, pull quotes, captions, and `small` print.
4. **Dashboards** — `font-variant-numeric: tabular-nums` on number columns so
   digits don't jitter between rows, tight 1.2 line-height on labels.
5. **Comment threads** — timestamps at `0.875rem` weight 400, body at 1.5–1.6,
   `overflow-wrap` on user-supplied text so a pasted URL can't break the row.
6. **E-commerce product pages** — price at weight 700 one scale-step above
   the title, tax note in `small`. Hierarchy carried by size and weight, not
   color.
7. **Design systems** — type tokens (`--text-sm`, `--text-lg`) map to the
   scale, and the loaded `@font-face` weights must match the token weights or
   every 600 label quietly turns into faux bold.
8. **Localized products** — per-glyph font stacks (`"Inter", "Noto Sans SC",
   sans-serif`) and a slightly looser `line-height: 1.8` for CJK, whose
   glyphs fill the em box.
9. **Long-form reading views** — `hyphens: auto` (requires a `lang`
   attribute on `<html>`), `60–75ch` measure, `::selection` styled, links
   underlined.
10. **Auth and settings screens** — labels at `0.875rem` weight 600, inputs
    with `font: inherit` so typed text matches the UI, and one column of
    `40ch` width so forms never sprawl.

## Common mistakes

| Symptom | Why | Fix |
|---|---|---|
| Text is invisible for seconds on a slow connection | `font-display: block` (FOIT) hides content until the file lands | `font-display: swap` |
| Bold looks smudged or uneven | Faux bold — the font only ships 400, browser fakes 700 | Load the real weight, or a variable font with `font-weight: 100 900` |
| Children's `line-height` stops scaling | A parent's `%` line-height is inherited in some engines as a computed *length* | Use the unitless number: `line-height: 1.6` |
| `vertical-align: middle` does nothing on a div | It only aligns inline-level boxes in a line box | `display: grid; place-items: center;` ([chapter 6](06-flexbox.md)) |
| Centered eyebrow text sits slightly left | `letter-spacing` adds space *after* the last glyph | Negative `margin-inline-end`, or accept the quirk |
| User font-size setting is ignored | Type set in `px` doesn't scale | Set sizes in `rem` |
| Page weighs several MB before first paint | Full font file (often CJK) shipped unsubset | `unicode-range` subsets, or a subsetting service |
| Headings have uneven, ugly gaps | UA default margins don't match your rhythm | Reset `margin-block` on headings |
| A long URL or word overflows its container | No wrapping rule on user text | `overflow-wrap: anywhere` (and `min-width: 0` in flex/grid children) |
| Body text runs the full 1400px width | No measure constraint | `max-width: 65ch` on the prose container |

## Practice

1. Set one paragraph to `font-family: serif`, then `sans-serif`, then
   `monospace` at the same size. Read a full paragraph in each. Feel why the
   family matters more than the size.
2. Take one paragraph and iterate only `line-height`: 1.0, 1.4, 1.6, 2.0.
   Write down which one you can read longest. (It's almost always 1.5–1.7.)
3. Build the `--step-*` scale above and style a short article with it —
   headings, body, small print — using *only* the variables. Now change the
   ratio from 1.25 to 1.333 and watch the whole page retune in one edit.
4. Load a Google Font with `display=swap` under devtools network throttling.
   Watch the fallback text appear first, then swap. Then switch to `block` and
   watch the text go invisible. Seeing both beats reading about them.
5. Prove `vertical-align`'s reputation: try to center a div with `middle`,
   fail, then fix it with `display: grid; place-items: center`.
6. Request `font-weight: 700` from a font file that only has 400. Compare it
   side by side with a real 700. Then load the variable font and confirm in
   the Network panel which files were fetched.
7. Put `max-width: 65ch` on an article and read it. Remove it and read again
   at 1600px wide. The discomfort you feel is the line-length rule proving
   itself.

## Questions

1. Why does a `font-family` stack always end with a generic family?
2. What is the difference between `line-height: 1.6` and `line-height: 160%`,
   and why is the first the safer choice?
3. What does `font-display: swap` change, and what does `block` do instead?
4. Why does `vertical-align: middle` fail on a div? What should you reach for
   instead?
5. What is a modular type scale, and what does a ratio of 1.25 mean?
6. Why does centered text with `letter-spacing` look slightly off?
7. Name two items from the readable-text checklist and explain why each one
   matters.

## Answers

1. **Generic families are the guaranteed fallback.** Named fonts may or may
   not exist on a given system; `serif`, `sans-serif`, and `monospace` are
   mapped by the OS, so the stack always resolves to something legible:

   ```css
   font-family: "Inter", -apple-system, "Segoe UI", Roboto, sans-serif;
   /* Output: first available entry wins; sans-serif is the safety net */
   ```

2. **Unitless is relative to the element's own size; percentages get frozen.**
   `line-height: 1.6` is inherited as a *number*, so each child recomputes it
   from its own font size. `160%` is resolved at declaration time and, in some
   engines, inherited as a length — a child at twice the font size keeps the
   old, too-small gap:

   ```css
   p  { font-size: 16px; line-height: 1.6; }    /* 25.6px gap, recomputed everywhere */
   h2 { font-size: 32px; }                      /* inherits 1.6 → 51.2px gap — correct */
   ```

3. **`swap` renders the fallback immediately and swaps when the file loads;
   `block` renders invisible text for up to ~3 seconds (FOIT).** Swap risks a
   brief re-render (FOUT); block risks hiding your content. Content wins:

   ```css
   @font-face {
     font-family: "Inter";
     src: url("/fonts/Inter.woff2") format("woff2");
     font-display: swap;   /* text visible from first paint */
   }
   ```

4. **`vertical-align` positions inline-level boxes against a line's baseline;
   a div is block-level, so it isn't in that conversation.** Use layout:

   ```css
   .parent { display: grid; place-items: center; }   /* both axes, one line */
   ```

   The line-box picture from 5.3 is the mental model: baseline alignment, not
   box centering.

5. **A modular scale derives every size from one ratio.** With 1.25, each step
   is 25% bigger than the one below — `16 → 20 → 25 → 31 → 39px`. The value of
   the staircase is that no size is arbitrary:

   ```css
   :root { --step-0: 1rem; --step-1: 1.25rem; --step-2: 1.563rem; }
   h3 { font-size: var(--step-2); }   /* 25px, derived not invented */
   ```

6. **`letter-spacing` puts space after every glyph, including the final
   one.** A centered line therefore carries half a character of trailing
   space, shifting the visual center. Nudge it back:

   ```css
   .eyebrow { letter-spacing: 0.12em; margin-inline-end: -0.12em; }
   ```

7. **Two examples:** *line length 45–75 characters* — past that, the eye
   loses the line on return sweeps; and *`font-display: swap`* — text that
   never goes invisible means slow connections still get content. Each is one
   line of CSS with an outsized effect on whether people can actually read
   the page.

## What you know now

- The core four — family stacks, rem sizing, unitless line-height, real
  weights — and the trap inside each one.
- The `@font-face` + `font-display: swap` pipeline, why `block` hides text,
  and how `unicode-range` subsetting keeps pages light.
- Why `vertical-align` doesn't center boxes, what it does instead, and what
  does center boxes.
- A modular type scale and vertical rhythm you can build by hand, plus the
  heading-margin reset that makes it hold.
- The readable-prose checklist — ten lines you can run on any page.

Next: [Flexbox](06-flexbox.md) — the one-dimensional layout engine, and the
centering question that has a real answer.
