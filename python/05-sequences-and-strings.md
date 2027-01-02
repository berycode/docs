---
layout: default
title: Sequences and strings
parent: Python
nav_order: 5
---

# Sequences and strings

Almost nothing you process in Python arrives as a single value: command-line
arguments, CSV rows, lines of a file, keystrokes, database results. Three
built-ins cover nearly all of it — `list` when you will edit it, `tuple` when
the shape is fixed, `str` when it is text — and they share one interface, so a
slice of one behaves like a slice of the next. The differences that matter are
mutability, and what each type is *for*.

This chapter walks the shared sequence interface, then each type's own tools:
list methods and sorting, tuple unpacking, the half-open slicing grammar,
string methods where `join` replaces the concatenation loop, f-strings with
real format specs — and it ends with the rule that decides everything
downstream: what can go into a set or be used as a dict key, and why
mutability is the line. Keep `scratch.py` open; outputs are in the comments,
and the surprising ones are the point.

## 5.1 Three types, one interface

`list`, `tuple` and `str` are all sequences: `len()`, indexing, slicing,
iteration, `in`, `+`, `*`:

```python
xs = [1, 2, 3]
t = (1, 2, 3)
s = "123"

print(len(xs), len(t), len(s))          # Output: 3 3 3
print(xs[1], t[1], s[1])                # Output: 2 2 2
print(xs + [4], t + (4,), s + "4")      # Output: [1, 2, 3, 4] (1, 2, 3, 4) 1234
print(xs * 2, "ab" * 2)                 # Output: [1, 2, 3, 1, 2, 3] abab
print(2 in xs, "2" in s)                # Output: True True
print(list(t), list(s))                 # Output: [1, 2, 3] ['1', '2', '3']
```

Every one of those operations builds a **new** object: `xs + [4]` leaves `xs`
alone, `"ab" * 2` is a fresh string. [Chapter 03](03-operators-and-expressions.md)
§3.5 already gave the reason — `+` is `__add__`, `*` is `__mul__`, and these
types implement them by returning new values. What differs between the three
is mutability: `list` can be edited in place, `tuple` and `str` cannot.

`*` looks harmless until the repeated item is mutable:

```python
row = [[0] * 3] * 3
row[0][0] = 1
print(row)                               # Output: [[1, 0, 0], [1, 0, 0], [1, 0, 0]]

grid = [[0] * 3 for _ in range(3)]
grid[0][0] = 1
print(grid)                              # Output: [[1, 0, 0], [0, 0, 0], [0, 0, 0]]
```

All three rows in the first list are **one row** in memory: `[[0] * 3] * 3`
copies the reference, not the inner list. `[0] * 3` itself never bit you
because ints are immutable — every slot really is independent — so the aliasing
only surfaces when the repeated item can be edited. The fix builds the inner
list each pass with a comprehension.

Under the hood the shared interface is a handful of dunders — `__len__`,
`__getitem__`, `__iter__`, `__contains__`, `__add__`, `__mul__`. Any class
that supplies them is a sequence as far as your code is concerned, which is
[chapter 04](04-control-flow.md) §4.2's iterator protocol plus indexing; the
built-ins are simply the implementations you reach for daily.

## 5.2 Lists: the sequence you edit

A `list` is an ordered, growable collection. The methods you will use every
day, all of them editing in place and returning `None` unless stated:

```python
xs = [3, 1, 2]
xs.append(4)
xs.extend([5, 6])
print(xs)                                 # Output: [3, 1, 2, 4, 5, 6]

xs.insert(0, 0)
print(xs)                                 # Output: [0, 3, 1, 2, 4, 5, 6]
print(xs.pop())                           # Output: 6
xs.remove(2)
print(xs)                                 # Output: [0, 3, 1, 4, 5]
print(xs.pop(1))                          # Output: 3
print(xs)                                 # Output: [0, 1, 4, 5]
```

`append(x)` adds one item — a list argument goes in as a single element;
`extend(iterable)` splices every item of the argument in. `pop()` removes and
**returns** the last item (`pop(i)` by index), `remove(x)` deletes the first
`x` and returns `None`, `del xs[i]` deletes by index without returning
anything. Sorting comes in two spellings, and they differ in what they give
back:

```python
xs = [3, 1, 2]
print(sorted(xs))                         # Output: [1, 2, 3]
print(xs)                                 # Output: [3, 1, 2] — sorted() left it alone
xs.sort()
print(xs)                                 # Output: [1, 2, 3] — sort() edited in place
print(sorted(["bb", "a", "ccc"], key=len))  # Output: ['a', 'bb', 'ccc']
```

`sorted(xs)` returns a new list and never touches `xs`; `xs.sort()` edits and
returns `None`, so `xs = xs.sort()` is the classic way to get `None` into a
variable. The `key=` argument is a function applied per item for comparison —
`key=len`, `key=str.lower`, `key=lambda r: r["date"]` — and `reverse=True`
flips the order. Use `sorted` when you need both the original and the sorted
version, or when the input is any iterable (a tuple, a dict's keys, a
generator); use `.sort()` when the list is yours to destroy and you want to
avoid the copy.

One aliasing trap carries straight over from
[chapter 02](02-types-and-variables.md) §2.1:

```python
a = [1, 2, 3]
b = a
b.append(4)
print(a)                                 # Output: [1, 2, 3, 4] — b was a label, not a copy
c = a.copy()
c.append(5)
print(a, c)                              # Output: [1, 2, 3, 4] [1, 2, 3, 4, 5]
```

`b = a.copy()` (or `b = a[:]`, or `b = list(a)`) gives an independent list —
but only one level deep: `c[0].append` would still show through if the items
themselves were lists. Copying deeply is `copy.deepcopy`, which chapter 13's
serialization work touches again.

## 5.3 Tuples: fixed records and unpacking

A `tuple` is an immutable sequence: once built it cannot be edited, which
makes it the right type for a record whose parts belong together — a
coordinate, a timestamp, a row of fields returned from a query:

```python
point = (3, 4)
x, y = point
print(x, y)                              # Output: 3 4

first, *rest = (1, 2, 3, 4)
print(first, rest)                       # Output: 1 [2, 3, 4]

a, b = 1, 2
a, b = b, a
print(a, b)                              # Output: 2 1 — the swap, no temp variable
```

Assignment to a tuple's item fails immediately:

```python
point = (3, 4)
point[0] = 9
# Output: TypeError: 'tuple' object does not support item assignment
```

The immutability is **shallow**, exactly like copying was:

```python
t = ([1], 2)
t[0].append(9)
print(t)                                 # Output: ([1, 9], 2)
```

The tuple's slots cannot be re-pointed, but the list inside a slot can still
be edited. That distinction decides whether the tuple can be a dict key —
§5.7 makes it concrete.

Two syntax details that trip everyone once. A single-element tuple needs the
trailing comma; without it you just have the value in parentheses:

```python
print(type((1)))                         # Output: <class 'int'>
print(type((1,)))                        # Output: <class 'tuple'>
print(type(()), type((1, 2)))            # Output: <class 'tuple'> <class 'tuple'>
```

And a tuple is a legal dict key as long as everything inside it is legal:

```python
cells = {(0, 0): "origin", (1, 2): "knight"}
print(cells[(0, 0)])                     # Output: origin
```

`list` cannot do that (§5.7), which is the second reason tuples exist beyond
"it won't change": they are the record type you can *use* as a key, pass to
`set`, and unpack in a `for` header — `for x, y in points:` reads the pair
straight into two names.

## 5.4 Slicing: the half-open grammar

Every sequence supports `seq[start:stop:step]`, and three rules explain the
whole form. **Stop is exclusive**, so the slice length at step 1 is
`stop - start`. **Indices may be negative**, counting from the end. **Defaults
fill the blanks**: start at 0, stop at the end, step 1.

```python
s = "abcdefgh"
print(s[2:5])                            # Output: cde — three characters: 5 - 2
print(s[:3])                             # Output: abc — from the beginning
print(s[4:])                             # Output: efgh — to the end
print(s[-3:])                            # Output: fgh — the last three
print(s[::2])                            # Output: aceg — every second
print(s[::-1])                           # Output: hgfedcba — reversed
print([1, 2, 3][0:99])                   # Output: [1, 2, 3] — stops are clamped, not errors
```

That last line is a real difference from indexing: `s[99]` raises
`IndexError`, `s[0:99]` silently stops at the end. Slicing never fails on
out-of-range bounds, which is what makes it safe for "give me the tail of
whatever you have".

Slicing **copies** (for `list`, `tuple` and `str`), which is a tool, not just
a fact:

```python
a = [1, 2, 3, 4]
b = a[:2]
b.append(99)
print(a)                                 # Output: [1, 2, 3, 4] — untouched
```

`b = a` aliases; `b = a[:2]` copies — the same choice as `a.copy()` in §5.2,
spelled shorter. For a full copy of a list, `a[:]` is idiomatic.

Slice assignment edits in place, and the right-hand side can have a different
length than the slice — the list grows or shrinks:

```python
a = [1, 2, 3, 4]
a[1:3] = [0]
print(a)                                 # Output: [1, 0, 4]
a[::2] = [7, 8]
print(a)                                 # Output: [7, 0, 8]
a[::2] = [1, 2, 3]
# Output: ValueError: attempt to assign sequence of size 3 to extended slice of size 2
```

The first assignment replaces a two-item slice with one item. The second is
an *extended* slice (a step other than 1): it selects two positions and was
given two values, so it fits. The third selects two positions and is handed
three — a plain slice would accept that by resizing, but an extended slice
cannot know where to grow, so Python refuses with the `ValueError` above.

## 5.5 Strings: text as an immutable sequence

`str` is a sequence of one-character strings: indexing gives a character,
`len` counts characters, `in` searches substrings, iteration yields one
character at a time. Assignment fails, because text does not change in place:

```python
s = "abc"
print(s[0], len(s), "b" in s)            # Output: a 3 True
s[0] = "A"
# Output: TypeError: 'str' object does not support item assignment
```

Every string method therefore **returns a new string**, which is why
`line.strip()` does nothing until you bind the result. The methods you will
actually type, grouped by what they answer:

```python
line = "  ada,alan,  grace  "
parts = line.strip().split(",")
print(parts)                             # Output: ['ada', 'alan', '  grace']
print([p.strip() for p in parts])        # Output: ['ada', 'alan', 'grace']
print(",".join(["ada", "alan"]))         # Output: ada,alan
print("2027-01-02".split("-"))           # Output: ['2027', '01', '02']
print("banana".replace("na", "NA"))      # Output: baNANA
print("banana".startswith("ba"))         # Output: True
```

`split` and `join` are inverses and between them replace almost every manual
loop over text. `split()` with no argument collapses runs of whitespace and
strips the ends for you; `split(",")` keeps empties and the spaces around
each field, which is why the third element above is still `'  grace'`.
**`join` is the one you
should use in a loop** — the `result = ""` / `result += piece` pattern builds
a new string on every pass:

```python
pieces = ["a", "b", "c"]
out = ""
for p in pieces:
    out += p + "-"
print(out)                               # Output: a-b-c-
print("".join([p + "-" for p in pieces]))  # Output: a-b-c-
```

Same output, one allocation instead of several — `join` measures the total
first and fills it once. Chapter 11 explains why the loop version is
quadratic in the number of pieces.

Two ways to *find* text, and they answer different questions:

```python
s = "banana"
print(s.find("na"))                      # Output: 2
print(s.find("zz"))                      # Output: -1 — "not found" is a value
print(s.count("na"))                     # Output: 2
print(s[2:4])                            # Output: na — the slice form of the same answer
print(s.index("zz"))
# Output: ValueError: substring not found
```

`find` returns `-1` when missing, `index` raises — so `s.find(x) != -1` and
`x in s` say the same thing, while `index` belongs where a missing substring
is a bug you want to hear about immediately. `count` counts non-overlapping
occurrences, and `s[2:4]` shows the payoff of §5.4: once you know the
position, the slice *is* the substring, no second search needed.

## 5.6 f-strings: expressions in the braces

An f-string (Python 3.6+, `f"..."`) interpolates **any expression** between
the braces, and after a colon comes a format spec — the same mini-language
[chapter 03](03-operators-and-expressions.md) §3.5 hinted at through
`__format__`:

```python
name = "ada"
n = 42
print(f"{name} scored {n}")              # Output: ada scored 42
print(f"{n:>8}|")                        # Output:       42| — right-aligned in 8
print(f"{n:08}")                         # Output: 00000042 — zero-padded
print(f"{3.14159:.2f}")                  # Output: 3.14
print(f"{1000000:,}")                    # Output: 1,000,000
print(f"{n:#x}")                         # Output: 0x2a
print(f"{name.upper()=}")                # Output: name.upper()='ADA'
```

The spec reads `[[fill]align][sign][width][.precision][type]`: `>8` means
right-aligned in 8 columns (use `<` for left, `^` for center), `08` pads with
zeros, `,` groups thousands, `.2f` keeps two decimals, `x` prints hex. The
trailing `=` is the debug specifier — it echoes the source expression before
the value, which is the fastest way to find out which of four variables in a
line is wrong.

Because the braces hold an expression, they can call methods, subscript, do
arithmetic, and use nested quotes (Python 3.12+ allows reusing the outer
quote inside):

```python
rows = [{"sku": "a1", "qty": 3}, {"sku": "b2", "qty": 1}]
for r in rows:
    print(f"{r['sku']}: {r['qty']:>3}")  # Output: a1:   3
                                          #         b2:   1
total = sum(r["qty"] for r in rows)
print(f"total = {total}")                # Output: total = 4
```

Two habits worth forming. First, **format at the edge**: compute in numbers,
turn into text only in the `f`-string — `f"{total / 100:.2f}"` instead of
rounding early, which chapter 02's float section warned about. Second, prefer
`f"{x=}"` over `print("x:", x)` in scratch code: it names itself and cannot
drift out of sync with the variable it prints.

## 5.7 The mutability line: what can key a dict or fill a set

Here is the rule the index promises: **dict keys and set members must be
hashable**, and hashable means the object's `__hash__` works and its value
never changes while it sits in the container. The mutable built-ins break the
second half, so they are out:

```python
d = {}
d[1] = "one"
d["k"] = "v"
print(d)                                 # Output: {1: 'one', 'k': 'v'}

d[[1, 2]] = "x"
# Output: TypeError: cannot use 'list' as a dict key (unhashable type: 'list')
```

A set refuses the same key for the same reason, from the other side:

```python
s = {[1, 2]}
# Output: TypeError: cannot use 'list' as a set element (unhashable type: 'list')
```

The line runs exactly here: `int`, `float`, `str`, `bool`, `None`, `tuple`,
`frozenset` are hashable; `list`, `dict`, `set` are not. A tuple is hashable
only if everything inside it is — the shallow immutability of §5.3 shows up
as a one-line error:

```python
ok = (1, "two", (3, 4))
print({ok})                              # Output: {(1, 'two', (3, 4))}
bad = ([1], 2)
s = {bad}
# Output: TypeError: cannot use 'tuple' as a set element (unhashable type: 'list')
```

**Values have no such restriction.** Only keys and members do, which is why
dicts are the universal record container:

```python
config = {"hosts": ["a", "b"], "meta": {"env": "prod"}}
print(config["meta"]["env"])             # Output: prod
```

Why does the container care? A dict computes `hash(key)` to pick a bucket,
then compares with `==` to find the slot. If you could edit a key after
insertion, its hash would no longer point at its bucket and the entry would be
found only by luck — the lookup would silently fail instead of raising.
Immutability is what makes the index trustworthy.

The same logic explains the custom-class trap you will meet in chapter 06:
defining `__eq__` on a class turns
off its default `__hash__`, so a class that compares equal suddenly refuses
to go into a `set`. When you want a set-friendly value object, give it back
an explicit `__hash__` — or, better, make it a `frozen=True` dataclass and
let the decorator do it for you.

## Where this shows up in real projects

1. **Parsing at the boundary** — `line.strip().split(",")` for CSV fields,
   `text.split()` for tokens, `pathlib`'s `parts` unpacked into names: every
   file, socket and CLI hands you strings and lists, and conversion happens
   once, at the edge.
2. **Records as tuples, rows as lists** — `for x, y in points:` unpacking
   coordinates, `zip(columns, values)` pairs, `(id, name)` dict keys for
   caches and indexes: the fixed shape of a tuple documents the record better
   than a comment.
3. **Log lines and messages** — f-strings in logging, error messages and
   CLI output, with the format spec doing alignment in tables and reports:
   compute in numbers, format once at the end.
4. **Building output the efficient way** — `", ".join(rows)` for HTTP
   bodies, SQL `IN (...)` clauses and file writes, never `+=` in a loop;
   `"".join` over a generator is the standard idiom.
5. **Set membership as a lookup** — `seen = set()` for duplicate detection,
   `dict` keyed by a tuple for coordinates or composite ids: both need
   hashable keys, so the mutability line decides the data structure you can
   reach for.

## Common mistakes

- **`xs = xs.sort()` binds `None`.** `list.sort()` edits in place and returns
  nothing; `sorted(xs)` is the form that returns a list. Symptom: your sorted
  variable prints `None` three functions later.
- **`append` where you meant `extend`.** `xs.append([1, 2])` adds one nested
  list; `xs.extend([1, 2])` adds two items. Symptom: `len()` is off by one
  and a loop iterates a list where it expected its elements.
- **`[[0] * 3] * 3` shares one row.** The outer `*` copies references.
  Symptom: writing to one row changes all of them. Fix: a comprehension,
  `[[0] * 3 for _ in range(3)]`.
- **`b = a` called a copy.** It is a second label (chapter 02 §2.1); use
  `a.copy()`, `a[:]` or `list(a)` — and remember copies of nested structures
  are shallow.
- **Editing a string in place.** `s[0] = "A"` raises `TypeError`; strings are
  immutable, so `s = s.strip()` (binding the result) or `s = s.replace(...)`
  is the only spelling that works.
- **`+=` to build text in a loop.** Each pass allocates a new string; with
  many pieces it is quadratic. Symptom: a slow report generator. Fix:
  `"".join(pieces)` — gather, then join once.
- **Forgetting the trailing comma.** `(1)` is an `int`, `(1,)` is a tuple.
  Symptom: `TypeError: cannot unpack non-iterable int` in a `for` header or
  an assignment that "should" have worked.
- **Using a list or dict as a dict key.** `TypeError: cannot use 'list' as a
  dict key (unhashable type: 'list')`. Symptom: caching by a mutable key.
  Fix: freeze it — use a tuple of its parts (if the parts are hashable) or a
  string.
- **Extended slice assignment with the wrong length.** `a[::2] = [1, 2, 3]`
  raises `ValueError: attempt to assign sequence of size 3 to extended slice
  of size 2`: steps other than 1 require an exact match, because the slice
  cannot resize.
- **`s.find(x)` compared to `0`.** `find` returns `-1` for "not found", so
  `if s.find(x):` is wrong for a match at position 0. Use `if x in s:` or
  `if s.find(x) != -1:`.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **Sequence interface.** Build `xs = [1, 2, 3]`, `t = (1, 2, 3)`,
   `s = "123"`; run `len`, indexing, `+`, `*`, `in` and `list()` on each, and
   try `xs[0] = 9`, `t[0] = 9`, `s[0] = "9"`.
   **Observe:** all three answer the shared interface identically; only the
   list accepts assignment, and the other two raise `TypeError: ... does not
   support item assignment`.
2. **The shared-row bug.** Type `row = [[0] * 3] * 3`, set `row[0][0] = 1`,
   print; then rebuild with the comprehension and repeat.
   **Observe:** the first version prints `[[1, 0, 0], [1, 0, 0], [1, 0, 0]]`
   — one row three times — and the second prints
   `[[1, 0, 0], [0, 0, 0], [0, 0, 0]]`.
3. **List methods.** Run §5.2's block, then call `xs.sort()` and print its
   return value; make `xs.append("xy")` and `xs.extend("xy")` and compare.
   **Observe:** `pop()` prints the removed item while `remove` prints
   `None`; `sort()` returns `None`; `append` adds one element (`"xy"`) while
   `extend` splices the string into two characters.
4. **Unpacking and swapping.** Run `first, *rest = (1, 2, 3, 4)`, the
   `a, b = b, a` swap, and `type((1))` versus `type((1,))`; then unpack a
   three-tuple with only two names.
   **Observe:** `1 [2, 3, 4]`, `2 1`, `<class 'int'>` then
   `<class 'tuple'>`, and `ValueError: not enough values to unpack`.
5. **Slicing lab.** Print §5.4's block — six slices of `"abcdefgh"` plus
   the clamped `[1, 2, 3][0:99]` — then `s[99]`, and run the three slice
   assignments including the bad extended one.
   **Observe:** clamped stops never raise, `s[99]` raises `IndexError`, and
   the mismatched extended slice raises `ValueError: attempt to assign
   sequence of size 3 to extended slice of size 2`.
6. **Find, split, join.** Run §5.5's `line` block, then `s.find("zz")`,
   `s.index("zz")`, `s.count("na")`, and build `"a-b-c-"` with a `+=` loop
   and with `join`.
   **Observe:** `find` answers `-1` where `index` raises `ValueError`,
   `count` says `2`, and both builders print `a-b-c-` while only one is
   linear in the number of pieces.
7. **F-string specs.** Print `f"{n:>8}|"` with `n = 42`, `f"{n:08}"`,
   `f"{3.14159:.2f}"`, `f"{1000000:,}"`, `f"{n:#x}"`, `f"{n=}"`, and a
   format of `total / 100` with `.2f`.
   **Observe:** alignment, padding, precision, grouping, hex and the echoed
   expression all come from one grammar — and the division formats exactly
   two decimals without rounding the number itself.
8. **The hashability line.** Try `d = {}; d[[1]] = "x"`, `s = {([1], 2)}`,
   `s2 = {(1, 2)}`, and put a plain `str`, `int` and `None` in a set.
   **Observe:** every mutable container raises `TypeError` naming the
   unhashable type (`unhashable type: 'list'`) while the immutables go in —
   the exact boundary that decides your choice of dict key or set member.

That loop — edit, run, read the output — is chapter 01's feedback cycle,
now aimed at the data itself instead of the control flow around it.

## Questions

1. State the shared sequence interface of `list`, `tuple` and `str`, and say
   why `xs + [4]` leaves `xs` unchanged. What goes wrong with
   `[[0] * 3] * 3`, and what is the fix?
2. `append` versus `extend`, `pop` versus `remove` versus `del`: what does
   each take, and what does each return? Contrast `sorted(xs)` with
   `xs.sort()`, and say when `key=` is the tool you want.
3. What is a tuple for, and in what sense is its immutability shallow?
   Give the two syntax traps around `(1)` versus `(1,)`, and two reasons a
   tuple beats a list as a dict key.
4. Write out the three slicing rules — stop semantics, negative indices,
   defaults. Why does `s[0:99]` work while `s[99]` raises, and when does
   slice assignment refuse to run?
5. Why do all string methods return new strings? Compare `find`, `index`,
   `count` and the slice `s[2:4]`, and explain why `join` beats `+=` in a
   loop.
6. What does the format-spec grammar after `:` in an f-string accept? Give
   one example each of alignment, zero-padding, precision, thousands
   grouping and the debug `=`, and say where computation should happen
   versus where formatting happens.
7. What is the mutability line for dict keys and set members, and which
   built-ins fall on each side? Why does a dict need immutable keys at all —
   walk hash, bucket and `==` — and what happens to a custom class's hash
   when you define `__eq__`?

## Answers

1. The interface is `len()`, indexing, slicing, iteration, `in`, `+` and
   `*`, supplied by `__len__`, `__getitem__`, `__iter__`, `__contains__`,
   `__add__` and `__mul__` — so any class implementing them is a sequence to
   your code. `+` and `*` call those methods and return **new** objects, so
   `xs + [4]` never edits `xs`. `[[0] * 3] * 3` copies the reference to the
   inner list, so all three rows are one object and `row[0][0] = 1` changes
   every printed row; `[[0] * 3 for _ in range(3)]` builds a fresh inner
   list each pass and isolates them.

2. `append(x)` adds one item (a list goes in nested), `extend(iterable)`
   splices in every element, and both edit in place and return `None`.
   `pop()` removes and returns the last item (or `pop(i)` at an index),
   `remove(x)` deletes the first matching value and returns `None`, `del
   xs[i]` deletes by index and returns nothing. `sorted(xs)` returns a new
   sorted list and leaves the input alone — it works on any iterable —
   while `xs.sort()` edits in place and returns `None`, so
   `xs = xs.sort()` binds `None`. `key=` names the per-item function used
   for comparison: `key=len`, `key=str.lower`, a lambda over dict fields.

3. A tuple is the fixed-shape record: a coordinate, a timestamp, a query
   row — parts that belong together and will not change. Its immutability is
   shallow: `t = ([1], 2); t[0].append(9)` succeeds because only the slots,
   not their contents, are frozen. `(1)` is just `1` in parentheses
   (`type` says `int`) while `(1,)` is the one-element tuple; an empty
   tuple is `()`. As a dict key a tuple works because it is hashable while
   a list is not, and unpacking (`for x, y in t:`) reads like the record it
   is — plus it can go in a `set` for deduplication.

4. Stop is exclusive (length at step 1 is `stop - start`), negative indices
   count from the end, and omitted bounds default to start 0, stop the end,
   step 1. Slice bounds are **clamped** rather than checked: `s[0:99]`
   simply stops at the end, while `s[99]` has no clamping to fall back on
   and raises `IndexError`. Slice assignment refuses when the slice has a
   step other than 1 and the replacement length differs from the number of
   positions selected — `a[::2] = [1, 2, 3]` selects two slots and is given
   three values, and an extended slice cannot resize, so Python raises
   `ValueError: attempt to assign sequence of size 3 to extended slice of
   size 2`.

5. Strings are immutable, so every "editing" method (`strip`, `replace`,
   `upper`, `lower`) constructs and returns a new string — forgetting to
   bind the result is the classic no-op. `find` returns the position or
   `-1`; `index` returns the position or raises `ValueError`; `count` counts
   non-overlapping occurrences; `s[2:4]` slices out the characters at a
   known position. `join` measures the total length once and allocates one
   string, while `+=` in a loop allocates a new string on every pass —
   quadratic in the number of pieces, which is why chapter 11 recommends
   gathering and joining.

6. After the colon comes `[[fill]align][sign][width][grouping][.precision]
   [type]`. `f"{n:>8}"` right-aligns in eight columns (`<`, `^` are the
   other alignments), `f"{n:08}"` zero-pads, `f"{x:.2f}"` keeps two
   decimals, `f"{n:,}"` groups thousands, `f"{n:#x}"` prints `0x2a`, and
   `f"{n=}"` echoes `n=42`. Compute in numbers — division, sums, arithmetic
   — and format only in the f-string at the edge, so precision is applied
   once for display and the stored value stays exact.

7. Keys and set members must be hashable: their `__hash__` must work and
   their value must not change while they are in the container. Hashable
   built-ins: `int`, `float`, `str`, `bool`, `None`, `tuple` (of hashables),
   `frozenset`; unhashable: `list`, `dict`, `set`, and any tuple containing
   them. A dict computes `hash(key)` to pick a bucket and then `==` to find
   the slot; a mutable key could change hash after insertion and land
   nowhere, so lookups would fail silently instead of raising — hence the
   `TypeError` at insertion, whose message names the unhashable type
   (`unhashable type: 'list'`). For a custom class,
   defining `__eq__` sets `__hash__` to `None` automatically (equal objects
   must hash equal, and Python will not guess), so the class becomes
   unhashable until you supply `__hash__` yourself or use `frozen=True`.

## What you know now

- `list`, `tuple` and `str` share one interface — `len`, indexing, slicing,
  `in`, `+`, `*` — built on `__len__`/`__getitem__`/`__iter__`, and every
  `+` or `*` returns a new object instead of editing one.
- `[[0] * 3] * 3` replicates a reference, not a row: mutable items repeated
  with `*` are shared, and a comprehension is the fix.
- Lists edit in place: `append`/`extend`/`insert` add, `pop`/`remove`/`del`
  take away (returning different things), `sorted` returns a copy and
  `xs.sort()` returns `None`, and `key=` is the per-item comparison hook.
- Tuples are fixed records with **shallow** immutability, need the trailing
  comma when single, unpack with `a, b = pair` and `first, *rest`, swap with
  `a, b = b, a`, and are legal dict keys when their contents are.
- Slicing is half-open with clamped bounds: `stop - start` at step 1,
  negative indices, `[::-1]` to reverse, slices copy, plain-slice
  assignment resizes, extended-slice assignment must match length exactly.
- Strings are immutable sequences of characters: methods return new
  strings, `split`/`join` are inverses, `find` says `-1` where `index`
  raises, and `join` replaces `+=` in every loop.
- f-strings take an expression plus a format spec — align, pad, precision,
  grouping, `#x`, and the `=` debug echo — with computation kept in numbers
  and formatting done at the edge.
- The mutability line: dict keys and set members must be hashable, so
  `int`/`str`/`tuple` qualify and `list`/`dict`/`set` do not — because a
  key whose hash could change would make the dict's own index a lie.

Next: Classes and objects — chapter 06: `__init__`, `self`, properties,
dataclasses, `__slots__`, and how to build a class that stays immutable.
