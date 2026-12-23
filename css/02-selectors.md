---
layout: default
title: Selectors
parent: CSS
nav_order: 2
---

# Selectors

A selector is a question you ask the document: *"which elements?"* The better your
question, the less CSS you write. This chapter is the full vocabulary — from `p`
to `:has()` — plus the scoreboard that decides which question wins when two of them
hit the same element.

In this chapter we build that vocabulary in layers: the four basic selector types
and why classes carry almost all of your styling, combinators for when you know
*where* an element sits rather than what it is, attribute selectors that pattern-match
HTML without JavaScript, pseudo-classes for state and position, pseudo-elements for
the pieces of an element you can't select directly — and then the specificity
scoreboard, which is the rule that settles every argument between two selectors.
Expect to read this chapter twice: once for the tour, once as a reference you come
back to while writing real CSS.

## 2.1 The basic five

```css
p { }                 /* every <p> element — type selector */
.card { }             /* every element with class="card" — class selector */
#header { }           /* the element with id="header" — id selector */
* { }                 /* every element — universal selector */
a { }                 /* type selector on <a> */
```

**Use classes.** Ninety-five percent of styles you write should hang off classes,
because classes are composable: one element, many classes:

```html
<button class="btn btn-primary btn-lg">Do the thing</button>
```

```css
.btn { padding: 0.5rem 1rem; border: 2px solid black; }
.btn-primary { background: gold; }
.btn-lg { padding: 0.75rem 1.5rem; font-size: 1.125rem; }
/* Output: one button, three independent decisions — base shape, color, size.
     Change any of the three without touching the markup. */
```

That composability is the whole argument. An ID is a single-use name: it can appear
once per page, it can't be reused on the next button, and an ID selector scores
high enough that overriding it later costs you a bigger weapon. Historically people
used IDs for JavaScript hooks; today we use `data-*` attributes or `data-testid`
for that, and keep IDs for the two things they're genuinely for: `<label for>`
targets and in-page anchors (`#section-2`).

The universal selector `*` is honest but blunt — it matches every element, including
`<head>`, `<script>`, and elements you forgot existed. It has one legitimate
everyday use, and you'll meet it in [chapter 3](03-the-box-model.md):

```css
* { box-sizing: border-box; }
/* Output: every element's width includes its padding and border.
     Specificity 0-0-0, so any real selector can override it. */
```

**Grouping shares a block, not a score.** Comma-separated selectors mean "either
of these," and each part is scored on its own when the cascade compares them:

```css
h1, h2, h3 { font-family: Georgia, serif; }
/* Output: identical to three separate rules with the same block.
     If something overrides h2, h1 and h3 are unaffected. */
```

> **The habit to build:** classes for styling, IDs for identity. If you find
> yourself writing `#main .nav ul li a { }`, stop — you're five selectors deep
> fighting a battle a single `.nav-link` class would have won.

## 2.2 Combinators — questions about relationships

Sometimes you don't know the class; you know *where* something sits. Combinators
express relationships in the DOM tree:

```css
article p { }              /* descendant: any <p> inside <article>, any depth */
article > p { }            /* child: only a <p> that is a DIRECT child */
h2 + p { }                 /* adjacent sibling: the <p> IMMEDIATELY after <h2> */
h2 ~ p { }                 /* general sibling: every <p> after an <h2> */
```

Drawn out:

```
<article>
  <p>1  ◄── descendant of article ✓   child of article ✓
  <section>
    <p>2  ◄── descendant ✓            child ✗ (child of section)
  </section>
  <p>3   ◄── child ✓
  <h2>Title</h2>
  <p>4   ◄── h2 + p  ✓ (right after h2)
         ◄── h2 ~ p  ✓
  <div><p>5</p></div>
  <p>6   ◄── h2 ~ p  ✓ (still a later sibling of h2)
</article>
```

The descendant selector (space) is the one you'll use most; the child selector
(`>`) is the one that saves you when nesting gets deep — it stops a rule written
for one card's title from leaking into a nested card. The sibling combinators are
rare in component CSS but gold in form and article markup: `h2 + p` gives you the
lede paragraph right under a heading, `label + input` the field right after its
label.

Two details people get wrong at first:

- **`+` means *no other element* between them** — not "somewhere after." A divider
  element sitting between the `h2` and the `p` breaks `h2 + p` completely, while
  `h2 ~ p` still matches.
- **Combinators score nothing.** Specificity comes from the parts, not the
  connectors:

  ```css
  article p { }        /* 0-0-2 — two type selectors */
  article > p { }      /* 0-0-2 — identical score; > adds no points */
  .card .title { }     /* 0-2-0 — two class selectors */
  ```

**Chaining refines the question.** Space-separated classes mean "all of these at
once," on one element:

```css
.btn.primary { }           /* only .btn that is also .primary — one element, both */
.card.featured .title { }  /* .title inside a .featured inside a .card */
/* Output: the first is a compound selector (one element, two conditions);
     the second is three questions stacked down the tree. */
```

A compound selector must all match the *same* element — `.btn.primary` is not "a
`.primary` somewhere near a `.btn`." For that you'd write `.btn .primary`.

## 2.3 Attribute selectors — pattern matching on HTML

Elements can be selected by their attributes and their values:

```css
a[target="_blank"] { }     /* exact value */
a[href^="https"] { }       /* starts with — external links */
a[href$=".pdf"] { }        /* ends with — file links */
a[href*="berry"] { }       /* contains — anywhere in the value */
input[type="email"] { }    /* the classic */
input:not([type="submit"]) { }
```

The full table of patterns — worth having in front of you:

| Pattern | Matches | Example |
| --- | --- | --- |
| `[disabled]` | attribute present, any value | `button[disabled]` |
| `[type="email"]` | exact value | `input[type="email"]` |
| `[rel~="nofollow"]` | `nofollow` as one word in a space-separated list | `[class~="btn"]` ≈ `.btn` |
| `[lang\|="en"]` | exactly `en` or starting with `en-` | `[lang\|="en"]` matches `en`, `en-US` |
| `[href^="https"]` | value starts with | `a[href^="https"]` |
| `[href$=".pdf"]` | value ends with | `a[href$=".pdf"]` |
| `[href*="berry"]` | value contains, anywhere | `img[src*="avatar"]` |
| `[data-state="open"]` | exact value on a data attribute | component state, see below |

Those three sigils — `^=`, `$=`, `*=` — replace surprisingly much JavaScript-era
selector logic. `a[href^="mailto:"]` styles every mail link; `img[src*="avatar"]`
finds avatar images; `[data-state="open"]` is how you style a component from its
own state attribute. Attribute selectors score like classes (`0-1-0`), so
`[type="email"]` and `.field` are on the same tier of the scoreboard.

Two practical notes:

- **Always quote the value.** `[href^="https"]` works, but quoting sidesteps the
  rules about what counts as a valid identifier — values with dots, slashes, or
  leading digits need the quotes anyway.
- **Case sensitivity:** attribute value matching is usually case-sensitive, except
  for certain attribute types (`type` on `<input>`, `rel` on `<a>`) where the spec
  treats values case-insensitively. You can force either with a flag:
  `[title="hello" i]` (insensitive) or `s` (sensitive).

```css
a[href^="HTTPS" i] { }
/* Output: matches href="https://…" regardless of how the URL is cased.
     Without the i flag, that selector matches nothing. */
```

## 2.4 Pseudo-classes — state and position

A pseudo-class is a selector with a condition attached: `:` followed by a name.
The element must match the selector *and* the condition. Think of it as a question
about the element's current situation rather than its identity.

### The everyday ones

```css
a:hover { }            /* pointer is over it */
a:focus { }            /* keyboard focus — don't skip this, see below */
a:active { }           /* currently being clicked */
input:disabled { }     /* attribute state */
input:checked { }      /* checkbox/radio state */
li:first-child { }     /* position among siblings */
li:last-child { }
li:nth-child(2n+1) { } /* odd rows */
li:nth-of-type(odd) { }
```

They group into four families you'll recognize once seen:

| Family | Members | What it asks |
| --- | --- | --- |
| Link states | `:link`, `:visited`, `:hover`, `:active` | where is this link in its life cycle? |
| Focus | `:focus`, `:focus-visible`, `:focus-within` | is the keyboard here? does this contain focus? |
| Structural | `:first-child`, `:last-child`, `:only-child`, `:nth-child()`, `:nth-of-type()`, `:root` | where does this sit among its siblings? |
| Form state | `:disabled`, `:checked`, `:required`, `:invalid`, `:valid`, `:placeholder-shown` | what does the browser think of this field? |

**Order matters for link styles.** `a:link`, `a:visited`, `a:hover`, and
`a:active` all score `0-1-1`, so source order decides — write them in **LVHA**
order (`:link`, `:visited`, `:hover`, `:active`) and your hover rule never gets
beaten by an earlier one:

```css
a:link { color: #06c; }
a:visited { color: #63c; }
a:hover { color: crimson; }     /* later in the file, same score — wins on hover */
a:active { color: red; }
/* Output: resting links are blue, visited purple, hovering crimson, pressing red. */
```

One honest limitation: `:visited` can only change a handful of properties — color,
background-color, border-color, outline-color and their relatives — so a script
can't probe your browsing history by measuring styled links. Don't build layouts
that depend on `:visited` sizing anything.

`:hover` deserves one warning: **never put essential information behind hover
only.** Touch devices don't hover, and users with motor impairments may never
trigger it. Hover can *reveal*; it can't *be the only place* something exists.

**`:focus` is not optional.** If someone tabs through your page, they need to see
where they are:

```css
a:focus-visible {
  outline: 3px solid black;
  outline-offset: 2px;
}
```

`:focus-visible` shows the outline for keyboard navigation but not after a mouse
click — the modern compromise. If you remove outlines, remove them only after
replacing them. A page you can't keyboard is a page half the internet can't use.
When your page has a widget with its own controls, scope the outline to it so a
global outline reset doesn't leave you with nothing (see the patterns in 2.7).

### Positioning with `nth-child`

The argument is an An+B expression — sounds scarier than it is:

```css
li:nth-child(1)      /* the first li */
li:nth-child(3n)     /* every third (3, 6, 9…) */
li:nth-child(2n)     /* every second — even rows */
li:nth-child(2n+1)   /* odd rows (same as :nth-child(odd)) */
li:nth-child(-n+3)   /* the first three */
li:nth-child(n+4)    /* from the fourth onward */
```

Read `An+B` as "every A-th element, starting from B." With `A = 2, B = 1` you get
1, 3, 5…; with `A = -1, B = 3` you get 3, 2, 1 — which is how `-n+3` means "the
first three": start at 3 and count down. Zebra tables, first-three-highlight
lists, fading out after item five — all `nth-child`:

```css
/* every row except the first, as a hairline separator */
.item + .item { border-top: 1px solid #ddd; }

/* the classic zebra */
tbody tr:nth-child(even) { background: #f7f7f7; }
/* Output: rows 2, 4, 6… get a light background; the combinator version
     produces the same visual separators with fewer, simpler rules. */
```

**The trap:** `:nth-child` counts *every* element child, whatever its type. In
markup where `<li>`s are mixed with other tags, or any list where a heading sits
first, `li:nth-child(1)` quietly matches nothing. `:nth-of-type` counts only
same-tag siblings — `<p>` among `<p>`s — which is what you usually meant:

```html
<ul>
  <h3>Members</h3>
  <li>Ada</li>     <!-- li:first-child ✗ (h3 is the first child)
                       li:first-of-type ✓ -->
</ul>
```

### The modern quartet: `:not()`, `:is()`, `:where()`, `:has()`

```css
input:not([type="checkbox"]) { }   /* negation, with full selector power inside */
nav :is(a, button) { }             /* either/or, written once */
:where(h1, h2, h3) { line-height: 1.2; }  /* same as :is, but ZERO specificity */
li:has(> img) { }                  /* "the li that CONTAINS an img child" */
```

Four things to know about each:

- **`:not()`** takes any selector list (in modern browsers) and inverts it. No
  more `.not-active` classes for things you can compute. It contributes no
  specificity itself — but its *most specific argument* does: `li:not(.active)`
  scores like `li` plus `.active`, i.e. `0-1-1`.
- **`:is()` / `:where()`** exist to DRY up selector lists. The difference is
  specificity: `:is()` takes the specificity of its *most specific* argument;
  `:where()` is always zero. That makes `:where()` perfect for base styles you
  want to be trivially overridable:

  ```css
  :where(h1, h2, h3) { margin: 1em 0; }   /* anyone can override with one class */
  h1 { font-size: 2.5rem; }               /* this wins easily — :where() scored 0 */
  /* Output: the heading keeps its 1em margins from the :where() rule and picks
     up 2.5rem from the plain rule, because zero specificity loses to everything. */
  ```

- **`:has()`** was the missing "parent selector" the community wanted for a
  decade. `label:has(input:checked)` styles a label from its input;
  `article:has(img)` finds image-bearing cards; `.form:has(:invalid)` finds the
  form with an error. It takes specificity like `:is()` — the most specific of its
  arguments. Use it, but remember it re-evaluates broadly — a `:has()` high in the
  tree can make the browser work harder on every DOM change. Fine for cards and
  forms; don't wrap your whole app in one.
- **`:focus-within`** deserves a mention next to them because it solves the same
  class of problem from the other direction: `.menu:focus-within { display: block; }`
  keeps a dropdown open while the keyboard is anywhere inside it, no JavaScript
  focus-tracking required.

## 2.5 Pseudo-elements — pieces of an element

Two colons, `::before` and `::after`, create elements *inside* the selected one,
fed by the `content` property:

```css
.price::before {
  content: "$";
  color: #888;
  margin-right: 0.25rem;
}

.badge::after {
  content: " NEW";
  background: gold;
  padding: 0 0.4em;
}
/* Output: <span class="price">9.00</span> reads "$9.00";
     the badge gains a gold " NEW" tag after its text. */
```

These generated boxes are children of the element — they inherit its text styles,
and they can be styled like any element. They start as `display: inline`, so when
you want one to behave like a block (a ribbon across a card, an avatar circle), you
set `display` on it like any other selector.

Rules of use:

- **They're decoration.** Screen readers don't reliably announce `content`, so
  never put meaning there (no text that must be read, no essential instructions).
  The `$` in `.price::before` is safe because the price itself is in the markup;
  a "Required" label that only exists in `::after` is not.
- **`content` is mandatory.** Without it, no box is generated at all. If your
  pseudo-element "does nothing," check `content` first.
- **You can also `content: attr(href)`** — pull an attribute's value into the
  display. `a[href^="http"]::after { content: " ↗"; }` marks external links, using
  the attribute itself as the source of truth.

Beyond the famous two, pseudo-elements exist for text you don't control directly:

```css
p::first-line { font-weight: bold; }   /* the first rendered line — yes, it moves
                                           when the line breaks move */
p::first-letter { font-size: 3em; float: left; }  /* drop cap */
input::placeholder { color: #999; opacity: 1; }   /* placeholder text */
::selection { background: gold; }                  /* what's highlighted */
li::marker { color: crimson; }                     /* the bullet or number */
```

`::first-line` and `::first-letter` are genuinely dynamic — they track the
*rendered* line/letter, which is why they're the only way to style a drop cap
without splitting text into spans. `::marker` styles the bullet or the counter on
list items and `<li>`-like elements; `::selection` has limited properties
(essentially color and background), so don't expect `::selection { transform: … }`
to do anything.

Specificity note for the whole family: a pseudo-element counts in the **element**
bucket, the same as a tag name. `.badge::after` scores `0-1-1`, not `0-2-0`.

## 2.6 The specificity scoreboard

When two selectors both match, CSS compares their scores. The score is a
three-part number — **(IDs, classes/attributes/pseudo-classes, elements)**
— commonly written as A-B-C or `0-0-0`:

| Selector | Score |
| --- | --- |
| `*` | `0-0-0` |
| `p` | `0-0-1` |
| `p span` | `0-0-2` |
| `.card` | `0-1-0` |
| `[type="email"]` | `0-1-0` (attributes score with classes) |
| `li:hover` | `0-1-1` (pseudo-classes score with classes) |
| `.card .title` | `0-2-0` |
| `#main` | `1-0-0` |
| `style="..."` inline | `1-0-0-0` (beats everything) |
| `!important` on a value | nuclear — beats the whole table |

Compare left to right: **IDs beat classes beat elements**, regardless of how many
of the lower category you stack. Three classes (`0-3-0`) lose to one ID (`1-0-0`).
Ten elements lose to one class.

```css
nav ul li a { }        /* 0-0-4 */
.nav-link { }          /* 0-1-0  ← wins, easily */
```

Worked examples — score these before checking:

```css
#nav .link.active { }          /* 1 ID, 2 classes        → 1-2-0 */
.nav .link.active:hover { }    /* 4 classes (hover counts) → 0-4-0 */
nav a.active { }               /* 2 elements, 1 class     → 0-1-2 */
header #nav .link { }          /* 1 ID, 1 class, 1 element → 1-1-1 */
```

`#nav .link.active` beats `header #nav .link`: both have one ID, but the first
has more classes, and the class column is compared before anything to the right of
it. Notice that selector *length* has nothing to do with it — `nav a.active` is
longer than `#nav` and loses by a mile.

`!important` sits outside the table entirely — covered honestly in
[chapter 12](12-cascade-deep-dive.md), but the short version: it flips the cascade
for that one declaration, and it's a tool for framework authors, not everyday
styling.

### Raising specificity honestly

The wrong way: `#app .card .title .icon { }` — you've made a rule nothing can
override without also writing an ID, and now you're stuck.

The right ways, in order of preference:

1. **Just move the rule down.** Same specificity, later wins — often all you need.
2. **Add a class to the element.** `<p class="intro">` + `.intro` beats `p`
   anywhere. This is why the class exists.
3. **Use `:where()` strategically** to keep base rules at zero specificity.
4. **Scope with a parent class** when working in a component:
   `.sidebar .nav-link` — one extra class, readable, overridable.

> **The gotcha that bites everyone:** specificity is a ratchet. Every shortcut you
> take to force a rule to win, everyone else must top later. Teams that write
> `!important` and `#id` early end up with stylesheets where the only way to change
> anything is a bigger bomb. Keep your scores low and your future self calm.

## 2.7 Practical patterns you'll actually write

**Links that look like buttons, buttons that look like links** — done with
`:is()`:

```css
:is(a.btn, button.btn) { cursor: pointer; }
```

**A component from its state attribute** (works with React/Vue state, no JS
selectors needed):

```css
.accordion[data-open="true"] .panel { display: block; }
.accordion[data-open="true"] .chevron { transform: rotate(180deg); }
/* Output: when the wrapper's data-open flips to true, the panel appears and
     the chevron turns. The HTML change alone drives the CSS. */
```

**Cards that respond to their own content:**

```css
.card:has(img) { padding: 0; }          /* image cards: image bleeds to the edge */
.card:has(img) .body { padding: 1rem; }
```

**External-link marking, zero HTML changes:**

```css
a[href^="http"]:not([href*="yourdomain.com"])::after {
  content: " ↗";
}
```

**Focus styles scoped to one widget** (so global outline resets don't hurt you):

```css
.search input:focus-visible {
  outline: 3px solid black;
  outline-offset: 0;
}
```

**Current page in a nav, no JavaScript class-swapping:**

```html
<a href="/docs" aria-current="page">Docs</a>
```

```css
a[aria-current="page"] { font-weight: 700; border-bottom: 2px solid currentColor; }
/* Output: the active nav item is bold and underlined — and screen readers
     announce it as the current page, which a visual-only .active class wouldn't. */
```

**Numeric columns right-aligned in a table** (leave the label column alone):

```css
tbody td:not(:first-child) { text-align: right; font-variant-numeric: tabular-nums; }
```

## 2.8 How the browser matches your selectors

You never see this happen, and it explains both the performance advice and the
debugging instinct to inspect first. Browsers match **right to left**:

```
CSS:  .card .title { }

<div class="card">          1. Start at the RIGHTMOST part: find every
  <p>By Ada</p>                .title in the document — cheap, one index.
  <h2 class="title">Ship it</h2> 2. For each hit, walk UP the ancestors:
</div>                        is any parent .card?
                             Only then does the element match.
```

Three practical consequences:

- **The last part of the selector is the anchor.** `nav ul li a` doesn't start by
  finding navs; it starts by finding *every* `<a>` in the document and then
  checking its ancestors four levels up. This is one of several reasons the
  `.nav-link` class is better — it's a single direct lookup.
- **`*` and long descendant chains are the expensive shapes.** A universal
  selector tests every element in the tree, and each extra ancestor hop is another
  walk per candidate. In a page with a few hundred nodes you will never notice; in
  a data grid with ten thousand rows updating on every keystroke, it shows up in
  the profiler.
- **`:has()` costs the most, because it inverts the work.** Instead of testing one
  element, the browser must watch a subtree and re-evaluate candidates when
  anything inside it changes. That's why the advice in 2.4 is "fine for cards and
  forms, don't wrap your whole app in one."

Don't over-rotate on this. Engines are heavily optimized and normal CSS is fast;
nobody should pick an uglier selector to save microseconds. The rule is: pick
selectors for clarity first, and reach for the profiler only when a profile tells
you matching is actually the problem.

## Where this shows up in real projects

1. **Docs and marketing navs** — the current page gets `aria-current="page"` and
   one attribute selector styles it, so the highlight can never drift out of sync
   with the URL the way a hardcoded `.active` class does.
2. **Component libraries** — variants stack as classes (`btn btn-primary btn-lg`),
   and base styles sit in `:where()` so a product team can override them with a
   single class instead of a specificity fight.
3. **E-commerce product grids** — `article:has(img)` gives media cards a flush
   image while text-only cards keep padding, and one `.card--sale` class handles
   the badge.
4. **Data tables** — `tbody tr:nth-child(even)` for zebra striping,
   `td:not(:first-child)` to right-align every numeric column, and
   `font-variant-numeric: tabular-nums` so digits line up in columns.
5. **Forms** — `input:invalid` styles only after a field is touched (paired with
   `:placeholder-shown` or `:user-valid` where supported), `input:focus-within`
   highlights the whole field wrapper, and `label:has(input:checked)` colors the
   option the user actually picked.
6. **Dropdowns and menus** — `:focus-within` keeps a menu open while the keyboard
   moves through its items, which is the difference between a usable menu and one
   that snaps shut on the first Tab.
7. **Design tokens in practice** — `:where()` for element defaults, custom
   properties for values, classes for exceptions: three layers, each with a
   predictable spot on the scoreboard.
8. **Content sites** — `p::first-letter` for drop caps,
   `article:has(img)` for featured stories, `::marker` to match bullet color to
   the brand.
9. **Link-heavy pages** — the external-link marker pattern
   (`a[href^="http"]:not([href*="yourdomain.com"])::after`) marks every outbound
   link without touching a single line of HTML.
10. **End-to-end tests** — Playwright and Cypress hang off `[data-testid="submit"]`
    attribute selectors, because a test hook that's also a styling hook is a test
    that breaks when the designer changes padding.
11. **Accessibility audits** — the two findings that come up every time: outlines
    removed with no `:focus-visible` replacement, and information only reachable
    via `:hover`.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| Style hits more elements than intended | Descendant selector too broad (`nav a` also matches ads inside a nav wrapper) | Use the child combinator `>` or add a class to the exact target |
| Your rule is in the file but loses | An ID selector or inline style outranks it | Add a class to the element, or scope with a parent class — never add a second ID |
| `!important` arms race in the team stylesheet | Specificity ratchet: everyone topped everyone | Fix the base: strip IDs and `!important` from defaults, keep base rules in `:where()` |
| `li:first-child` matches nothing | It matches the first *child*, not the first `li` — something else sits first, or markup is mixed | Use `:first-of-type`, or fix the markup |
| `h2 + p` doesn't match | Another element sits between the heading and the paragraph | Check the DOM; adjacency allows no element in between |
| Hover styles dead on phones | Touch has no hover | Reveal on hover, but keep the information present without it |
| Keyboard users get lost on your page | Outlines removed globally with no replacement | Restore with `:focus-visible`, ideally scoped per widget |
| Dropdown closes the moment you Tab into it | Menu visibility tied to `:hover` only | Drive it with `:focus-within` |
| `::after` box never appears | No `content` property — no box is generated at all | Add `content: ""` (or `attr(...)`) to the pseudo-element |
| Badge text missing for screen readers | Meaning lives in generated content | Keep real text in the HTML; use pseudo-elements for decoration |
| `:has()` makes interactions janky | It re-evaluates broadly on DOM changes | Scope it to a card or form, not the app root |
| Attribute selector matches nothing on some links | Case mismatch (`HTTPS` vs `https`) | Add the `i` flag, or match the case the markup actually uses |

## Practice

Build a scratch page with a nav, an article containing headings and paragraphs, a
list, a table, and a form. Then:

1. Style every link inside the nav only — first with a descendant selector, then
   redo it with a class. **Observe:** the class version survives when you delete
   other rules; the descendant version doesn't, and it also leaks into any link you
   later add elsewhere in the nav.
2. Write `h2 + p` and `h2 ~ p`, add a second paragraph after a divider element, and
   predict which matches before you look. **Observe:** the divider kills `+` but
   leaves `~` alone.
3. Build a zebra table with `:nth-child(even)`, then add a
   `:not(:first-child)` border pattern instead. **Observe:** both produce
   separators, but the combinator version doesn't care how many columns you have.
4. Use `:has()` to give an article a gold border *only when it contains an image*.
   **Observe:** the border appears and disappears as you add and remove `<img>`
   tags — no JavaScript.
5. Score these by hand before testing in devtools:
   `#nav .link.active`, `.nav .link.active:hover`, `nav a.active`,
   `header #nav .link`. **Observe:** the answers are `1-2-0`, `0-4-0`, `0-1-2`,
   `1-1-1` — and `:hover` really does count in the class bucket, which surprises
   almost everyone the first time.
6. Tab through the page with the mouse parked. **Observe:** where the outline
   lands with `:focus` versus `:focus-visible`, then delete your outline rules and
   watch the page become unusable by keyboard.
7. Add `target="_blank"` to two links and style them with
   `a[target="_blank"]::after { content: " ↗"; }`. **Observe:** the marker follows
   the attribute, not a class — then flip one link's `target` and watch the marker
   move on its own.
8. In mixed markup (an `<h3>` before the `<li>`s), predict `li:first-child` versus
   `li:first-of-type`. **Observe:** only the `-of-type` version matches, because
   `nth-child`/`first-child` count every element sibling.

## Questions

1. What question does a selector ask? In daily practice, what's the difference
   between using a class selector and an ID selector?
2. State the four combinators and give one example of each, including what the
   adjacent-sibling combinator refuses to match across.
3. What do `^=`, `$=`, and `*=` mean? Give one real use for each.
4. `:is()` and `:where()` select the same elements. What differs between them, and
   which would you use for base typography that components must be able to override?
5. Score `#main .card p` and `.card p:hover`. Which one wins, and why?
6. What's the difference between `:nth-child()` and `:nth-of-type()`? When does it
   matter?
7. Why is a tooltip whose only copy lives behind `:hover` a bug? What's the
   `:has()` performance caution on top of that?

## Answers

1. A selector asks *"which elements?"* — it points at the elements a rule should
   apply to. In practice, classes are reusable and composable (one element, many
   classes; one class, many elements) and score low enough to override, while IDs
   are unique per page and score `1-0-0`, so anything styled by an ID resists being
   changed later:

   ```css
   .btn { background: gold; }        /* 0-1-0 — the next rule can beat it */
   #submit { background: gold; }     /* 1-0-0 — only an ID or inline style beats it */
   ```

2. **Descendant** (`article p`) matches at any depth; **child** (`article > p`)
   matches only direct children; **adjacent sibling** (`h2 + p`) matches the
   element *immediately* after — no other element may sit between them;
   **general sibling** (`h2 ~ p`) matches every later sibling:

   ```css
   article p { }   /* ✓ paragraph anywhere inside the article */
   article > p { } /* ✓ only direct children — a <section>'s paragraph misses */
   h2 + p { }      /* ✗ if a <div> sits between the h2 and the p */
   h2 ~ p { }      /* ✓ every p after the h2, however far down */
   ```

3. `^=` means the value *starts with* — `a[href^="https"]` finds secure links.
   `$=` means *ends with* — `a[href$=".pdf"]` finds file links. `*=` means
   *contains anywhere* — `img[src*="avatar"]` finds avatar images. All three score
   like a class (`0-1-0`).

4. They match the same elements; the difference is specificity. `:is()` takes the
   score of its most specific argument, `:where()` always scores zero:

   ```css
   :where(h1, h2, h3) { font-weight: 600; }  /* 0-0-0 — any class can override */
   h2.comp { font-weight: 400; }             /* 0-1-1 — wins with no contest */
   /* Output: the base rule applies everywhere except where a class says otherwise. */
   ```

   Use `:where()` for base styles; use `:is()` when you want the grouped rule to
   still compete on equal terms.

5. `#main .card p` is `1-1-1` (one ID, one class, one element). `.card p:hover` is
   `0-2-1` (two classes — `.card` and `:hover` — plus one element). The first wins:
   the ID column is compared first, and `1 > 0`, so nothing in the later columns
   gets a chance.

6. `:nth-child()` counts *all* element siblings regardless of type;
   `:nth-of-type()` counts only siblings of the same element type. It matters the
   moment markup is mixed:

   ```html
   <ul><h3>Team</h3><li>Ada</li></ul>
   ```
   ```css
   li:first-child { color: red; }       /* matches nothing — h3 is the first child */
   li:first-of-type { color: red; }     /* matches Ada */
   ```

7. Touch devices don't fire hover, and keyboard/motor-impaired users may never
   trigger it — so the information exists only for people with a mouse. Hover may
   *reveal* content, never *hold* the only copy of it. Separately, `:has()` earns
   its performance caution because it re-evaluates a whole subtree on every DOM
   change: fine scoped to a card or a form, expensive when it hangs off the
   document root and everything below it moves.

## What you know now

- Every selector family: type, class, ID, universal, attribute, combinator,
  pseudo-class, pseudo-element — and how grouping and chaining combine them.
- The four combinator relationships, why `+` allows nothing in between, and that
  combinators add no specificity.
- Attribute matching with `^=`, `$=`, `*=` and the case-sensitivity flags.
- The pseudo-class families (link, focus, structural, form), LVHA order, why
  `:nth-of-type` exists, and the `:not()`/`:is()`/`:where()`/`:has()` quartet.
- Pseudo-elements: generated content, its accessibility limits, and the text
  pseudo-elements from `::first-line` to `::marker`.
- The specificity scoreboard and how to win *without* inflating scores.
- How the browser matches selectors right to left, and where that starts to cost.
- Why hover-only information and missing focus styles are bugs, not preferences.

Next: [The box model](03-the-box-model.md) — every element is a box, and the
numbers inside the box are not the numbers you asked for.
