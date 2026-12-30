---
layout: default
title: Home
nav_order: 1
has_children: true
---

# BeryCode Docs

Documentation for the languages BeryCode teaches. Written the way a patient senior
developer would explain things over their shoulder: first principles first, real
examples you can paste into a file, diagrams for anything spatial, and honest notes
about the parts that bite.

## Available documentation

| Language | Status | Start here |
| --- | --- | --- |
| CSS | Complete — basic to advanced | [CSS documentation](css/) |
| Java | Complete — basic to advanced | [Java documentation](java/) |
| Python | Complete — basic to advanced | [Python documentation](python/) |
| More languages | Coming soon | — |

## How these docs are organized

Each language gets its own folder with numbered chapters. The numbering is a
suggested reading order, not a rule — jump around once you know the terrain.

```
language/
  README.md        <- index, learning path, how the chapters fit together
  01-*.md          <- foundations
  02-*.md          <- each chapter builds on the last
  ...
```

## Ground rules we write by

- **Every idea starts from why it exists.** Syntax you understand sticks around;
  syntax you memorized leaves the moment the interview ends.
- **Code first, prose second** where prose isn't needed. You learn CSS by reading
  CSS.
- **Diagrams for space.** Layout is geometry; paragraphs about geometry are cruel.
- **The gotchas get named out loud.** Margin collapse, stacking contexts, `100vh`
  on mobile — you'll meet them, so we introduce them before they ambush you.

## Using the docs alongside BeryCode

The lessons at [berycode.com](https://berycode.com) let you run code in the browser.
These docs are the companion reference: read a chapter, then do the exercises in the
playground. Docs explain, lessons drill.

## Contributing

Spot a mistake or a paragraph that reads like it was written by a committee?
Open an issue or a PR. Chapters are plain Markdown — no build step, no tooling to
learn.
