---
layout: default
title: Selectors
parent: CSS
nav_order: 2
---

# Selectors

A selector is a question you ask the document: *"which elements?"* The better your
question, the less CSS you write. This chapter is the full vocabulary — from
`p` to `:has()` — plus the scoreboard that decides which question wins when two of
them hit the same element.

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
```

IDs, by contrast, can only appear once per page and can't be reused — and an ID
selector is extremely specific, which means it's very hard to override later.
Historically people used IDs for JavaScript hooks; today we use `data-*` attributes
or `data-testid` for that, and keep IDs for the two things they're genuinely for:
`<label for>` targets and in-page anchors (`#section-2`).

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
(`>`) is the one that saves you when nesting gets deep. The sibling combinators are
rare in component CSS but gold in form and article markup.

**Chaining refines the question.** Space-separated classes mean "all of these at
once":

```css
.btn.primary { }        /* only .btn that is also .primary — one element, both */
.card.featured .title { }  /* .title inside a .featured inside a .card */
```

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

Those three sigils — `^=`, `$=`, `*=` — replace surprisingly much JavaScript-era
selector logic. `a[href^="mailto:"]` styles every mail link; `img[src*="avatar"]`
finds avatar images; `[data-state="open"]` is how you style a component from its
own state attribute.

Case sensitivity: attribute value matching is usually case-sensitive, except for
certain attribute types (`type` on `<input>`, `rel` on `<a>`) where the spec
treats values case-insensitively. You can force either with a flag:
`[title="hello" i]` (insensitive) or `s` (sensitive).

## 2.4 Pseudo-classes — state and position

A pseudo-class is a selector with a condition attached: `:` followed by a name.
The element must match the selector *and* the condition.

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

Zebra tables, first-three-highlight lists, fading out after item five — all
`nth-child`:

```css
/* every row except the first, as a hairline separator */
.item + .item { border-top: 1px solid #ddd; }

/* the classic zebra */
tbody tr:nth-child(even) { background: #f7f7f7; }
```

`:nth-of-type` counts only same-tag siblings — `<p>` among `<p>`s — which matters
when tags are mixed.

### The modern trio: `:not()`, `:is()`, `:where()`, `:has()`

```css
input:not([type="checkbox"]) { }   /* negation, with full selector power inside */
nav :is(a, button) { }             /* either/or, written once */
:where(h1, h2, h3) { line-height: 1.2; }  /* same as :is, but ZERO specificity */
li:has(> img) { }                  /* "the li that CONTAINS an img child" */
```

Three things to know about each:

- **`:not()`** takes any selector list (in modern browsers) and inverts it. No
  more `.not-active` classes for things you can compute.
- **`:is()` / `:where()`** exist to DRY up selector lists. The difference is
  specificity: `:is()` takes the specificity of its *most specific* argument;
  `:where()` is always zero. That makes `:where()` perfect for base styles you
  want to be trivially overridable:

  ```css
  :where(h1, h2, h3) { margin: 1em 0; }   /* anyone can override with one class */
  h1 { font-size: 2.5rem; }               /* this wins easily — :where scored 0 */
  ```

- **`:has()`** was the missing "parent selector" the community wanted for a
  decade. `label:has(input:checked)` styles a label from its input;
  `article:has(img)` finds image-bearing cards; `.form:has(:invalid)` finds the
  form with an error. Use it, but remember it re-evaluates broadly — a `:has()`
  high in the tree can make the browser work harder on every DOM change. Fine for
  cards and forms; don't wrap your whole app in one.

## 2.5 Pseudo-elements — pieces of an element

Two colons, `::before` and `::after`, create elements *inside* the selected one,
fed by the `content` property:

```css
.price::before {
  content: "$";
  color: #888;
  margin-right: 0.25em;
}

.badge::after {
  content: " NEW";
  background: gold;
  padding: 0 0.4em;
}
```

These generated boxes are children of the element — they inherit its text styles,
and they can be styled like any element. Rules of use:

- **They're decoration.** Screen readers don't reliably announce `content`, so
  never put meaning there (no text that must be read, no essential instructions).
- **`content` is mandatory.** Without it, no box is generated at all.
- **You can also `content: attr(href)`** — pull an attribute's value into the
  display. `a[href^="http"]::after { content: " ↗"; }` marks external links, using
  the attribute itself as the source of truth.

Beyond the famous two, pseudo-elements exist for text you don't control directly:

```css
p::first-line { font-weight: bold; }   /* the first rendered line — yes, it moves
                                           when the line breaks move */
p::first-letter { font-size: 3em; float: left; }  /* drop cap */
input::placeholder { color: #999; opacity: 1; }   /* placeholder text */
selection highlight: ::selection { background: gold; }
```

`::first-line` and `::first-letter` are genuinely dynamic — they track the *rendered*
line/letter, which is why they're the only way to style a drop cap without splitting
text into spans.

## 2.6 The specificity scoreboard

When two selectors both match, CSS compares their scores. The score is a
three-part number — **(inline, IDs, classes/attributes/pseudo-classes, elements)**
— commonly written as A-B-C or `0-0-0`:

| Selector | Score |
| --- | --- |
| `*` | `0-0-0` |
| `p` | `0-0-1` |
| `p span` | `0-0-2` |
| `.card` | `0-1-0` |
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

## 2.8 Try it

With a scratch page containing a nav, an article with headings, a list, and a
form:

1. Style every link inside the nav only — with a descendant selector, then redo
   it with a class. Feel the difference in override-ability.
2. Write `h2 + p` and `h2 ~ p`, add a second paragraph after a divider element,
   and predict which matches before you look.
3. Build a zebra table with `:nth-child(even)`, then add a `:not(:first-child)`
   border pattern instead. Compare.
4. Use `:has()` to give an article a gold border *only when it contains an image*.
5. Score these by hand before testing in devtools: `#nav .link.active`,
   `.nav .link.active:hover`, `nav a.active`, `header #nav .link`.
   (Answers: `1-3-1`, `0-4-1`… check how `:hover` counts — it's a
   pseudo-class, so it adds to the class bucket.)

## What you know now

- Every selector family: type, class, ID, universal, attribute, combinator,
  pseudo-class, pseudo-element.
- `:is()`/`:where()`/`:not()`/`:has()` and when each one earns its place.
- The specificity scoreboard and how to win *without* inflating scores.
- Why hover-only information and missing focus styles are bugs, not preferences.

Next: [The box model](03-the-box-model.md) — every element is a box, and the
numbers inside the box are not the numbers you asked for.
