---
layout: default
title: Types and variables
parent: Python
nav_order: 2
---

# Types and variables

Python has no type declarations. You write `x = 10`, then twenty lines later
`x = "ten"`, and nothing at the moment of writing complains — the interpreter
finds out only when a line runs and needs the object to be something it isn't.
That freedom is why a Python script is twenty lines instead of fifty, and it
is also why a `TypeError` turns up on a path no test walked, three functions
away from the line that caused it.

This chapter answers the questions that separate guessing from reasoning: what
a name points at when you assign, which built-in types you will use daily and
where each one lies, how conversions behave, and what `is` really tests. It
ends with the trap the index promises here — the mutable default argument,
where `def f(x, acc=[])` accumulates state across every call for the life of
the process.

Keep `scratch.py` open beside you. Every snippet runs as written on Python
3.14, outputs are in the comments, and the errors matter as much as the
successes.

## 2.1 Names are labels, not boxes

Assignment does not put a value into a container. It sticks a label onto an
object:

```python
a = [1, 2]
b = a                  # a second label on the SAME list
b.append(3)
print(a)               # Output: [1, 2, 3]
print(a is b)          # Output: True
print(type(a))         # Output: <class 'list'>
print(id(a) == id(b))  # Output: True
```

`a` and `b` are two stickers on one list — nothing was copied. This is
**aliasing**, the source of half the "why did my list change?" bugs you will
ever write. The other half is **rebinding**: pointing the label somewhere
else.

```python
a = [4, 5]             # a now labels a NEW list
print(b)               # Output: [1, 2, 3]
print(a is b)          # Output: False
print(id(a) == id(b))  # Output: False
```

Two operations, one word: `a = ...` moves the label, `b.append(...)` edits
the object behind it. Same-looking syntax, opposite effects on every other
name that shares the object.

Take one thing from this section: **a name has no type; an object has a
type.** `type(a)` asks about whatever `a` points at right now, and `id()` is
CPython's address for that object — unique while it lives, reclaimed the
moment nothing references it:

```python
n = 10
print(type(n))   # Output: <class 'int'>
n = "ten"
print(type(n))   # Output: <class 'str'>
print(n + "!")   # Output: ten!
```

Same label, two objects, two types; nothing about `n` changed except where it
points. "Variable" is the wrong mental model — it implies a box whose
contents you overwrite. The accurate word is **binding**: `n` is bound to an
object, and reassignment rebinds it. Once you see labels, `n = n + 1` stops
being mysterious (build a new int, move the label), and you start asking
whether a name shares an object with anything else.

## 2.2 The types you'll actually use

Seven built-ins cover most real code, plus the four containers that own
chapters 05 and 10:

| Type | What it is | The thing to know |
| --- | --- | --- |
| `int` | Arbitrary-precision integer | No overflow, ever — it just grows |
| `float` | IEEE 754 double | Binary, so `0.1` is not exactly `0.1` |
| `bool` | `True` / `False` | It *is* an `int`: `True + True` is `2` |
| `None` | The empty value | One object; test it with `is None` |
| `str` | Text | Immutable — every "edit" returns a new string |
| `bytes` | Raw bytes | Binary, not text — chapter 13 |
| `list` / `dict` / `tuple` / `set` | Containers | Chapters 05 and 10 own these |

**`int` has no overflow.** C and Java wrap at the type's limit; Python's
`int` grows until memory runs out:

```python
print(2 ** 1000)        # Output: 32733906078961418700131896968... (302 digits)
print(type(2 ** 1000))  # Output: <class 'int'>
```

That is a real feature — counters, IDs and file sizes never silently wrap
negative. The cost is memory: each `int` is a variable-length array with an
object header, so bulk huge ints are heavy.

**`float` is IEEE 754 double precision**, which means binary, which means
most decimal fractions have no exact representation. The gotcha that bites
everyone:

```python
print(0.1 + 0.2)        # Output: 0.30000000000000004
print(0.1 + 0.2 == 0.3) # Output: False
```

Not a rounding error in your code — a property of the format. So equality on
computed floats is never `==`; it is a comparison against a tolerance,
`abs(a - b) < 1e-9`, or `math.isclose(a, b)` when relative error matters.
The rule to carry now: **`==` on two floats that came out of arithmetic is a
bug waiting to be written.**

**`bool` is a subclass of `int`.** `True` and `False` behave like `1` and `0`
in arithmetic:

```python
print(isinstance(True, int))  # Output: True
print(True + True)            # Output: 2
print(type(True))             # Output: <class 'bool'>
```

Handy in counters (`total += ok`), confusing where `False` and `0` must stay
distinct.

**`None` is the one true singleton** — the return value of a function with no
`return`, the "no value" marker for optional things, and there is exactly one
in the whole program:

```python
x = None
print(type(x))    # Output: <class 'NoneType'>
print(x is None)  # Output: True
```

Never write `x == None`; see §2.5.

**`str` is immutable.** Every method that looks like an edit returns a new
string and leaves the original alone, which is why `+` in a loop is the
classic performance trap:

```python
s = "hello"
print(s.upper())  # Output: HELLO
print(s)          # Output: hello  — s never changed
```

Immutability buys hashable keys and cheap sharing. Chapter 05 has the full
treatment.

**`bytes` is binary, `str` is text.** A binary-mode read gives you `bytes`, a
text-mode read gives you `str`. They do not concatenate and do not compare
equal; conversion is an explicit encoding decision. Getting that boundary
wrong is most of the pain in chapter 13, so meet it now:

```python
print(type(b"\x00\xff"))  # Output: <class 'bytes'>
print(b"ab" == "ab")      # Output: False
```

The four containers — `list`, `dict`, `tuple`, `set` — are where your data
actually lives; chapters 05 and 10 own their ordering, hashing and membership
rules. This chapter covers the scalar types underneath them.

## 2.3 Dynamic typing, honestly

The precise statement: **names have no types; the objects they point at do.**
Reassignment does not change a variable's type — it points a label at a
different object: `n = 10` followed by `n = "ten"` leaves `type(n)` reading
`<class 'str'>`, with no conversion anywhere.

Nothing was converted. The `int` 10 survived until no name referenced it, and
then it was collected.

The practical consequence is where errors move to. In a static language a
mismatched type fails when you build; in Python it fails when the line runs:

```python
print("5" + 1)
# Output: TypeError: can only concatenate str (not "int") to str
```

That is the whole trade in one line. Python is *dynamic* (checked at run
time) and *strong* (no silent coercion — [chapter 01](01-what-python-actually-is.md)
settled that distinction). What you lose is the early check: a function
handed a string instead of an int is happy until the first `+`, which may be
in production, on a Friday.

The companion idea is **duck typing**: code cares what an object *does*, not
what it *is*. A function that iterates works on anything iterable, with no
type in the signature to declare:

```python
def double(items):
    return [n * 2 for n in items]

print(double([1, 2, 3]))   # Output: [2, 4, 6]
print(double((1, 2, 3)))   # Output: [2, 4, 6]  — a tuple, same code
```

That is what makes small Python programs short — and what makes a typo in a
name a run-time error instead of a build error.

**This is not chaos: types don't lie, they just aren't checked early.** Every
value carries a real type at every moment, `+` still refuses to concatenate a
string and an int, and nothing is coerced behind your back. Python skips only
the up-front audit. Type hints are the answer — `def double(items: list[int])
-> list[int]`, verified by `mypy`, `pyright` or `ruff` — the static pass your
compiler would have done, changing nothing at run time (chapter 16). Until
then: small functions, obvious names, and reading the traceback instead of
blaming the language.

## 2.4 Converting between types

Python never converts for you silently, so every conversion is a call you
write. The four you will use daily:

```python
print(int("42"))    # Output: 42   text -> whole number
print(float("3.5")) # Output: 3.5  text -> decimal
print(str(99))      # Output: 99   number -> text
print(int(3.9))     # Output: 3    truncates, does NOT round
```

Two traps hide in that block. First, `int()` on a `float` **truncates toward
zero** — `int(3.9)` is `3`, not `4`, and `int(-3.9)` is `-3`. If you wanted
rounding, ask for it: `round(3.9)` is `4`. Second, `int()` on *text* parses,
it does not coerce:

```python
print(int("3.9"))
# Output: ValueError: invalid literal for int() with base 10: '3.9'
```

The same function that happily truncated `3.9` refuses `"3.9"` — one takes a
number and narrows it, the other takes a string and must match its grammar.
Text from a user or a file can raise `ValueError` at any moment, so wrap it
(chapter 09 owns the handling).

Then there is `bool`, where beginners get hurt:

```python
print(bool(""))       # Output: False
print(bool("0"))      # Output: True
print(bool("False"))  # Output: True
```

`bool` on a string asks one question: *is it empty?* The general rule —
**truthiness** — is a short list of exceptions and nothing else:

| Falsy (converts to `False`) | Everything else is `True` |
| --- | --- |
| `0`, `0.0`, `0j` | any other number, including `-1` |
| `""` (empty string) | any non-empty string, including `"False"` |
| `[]`, `{}`, `()`, `set()` | any non-empty container |
| `None`, `False` | any other object, including `True` |

So the trap is this line, which you will write once and remember forever:

```python
count = 0
if count:
    print("has items")
else:
    print("empty or zero")
# Output: empty or zero
```

`if count:` does not mean "count exists". It means "count is non-empty and
non-zero" — and a legitimate `0` (zero results, zero retries, a valid price
of nothing) silently takes the wrong branch. Say what you mean instead:
`if count is not None:` when absence is the question, `if count > 0:` when
quantity is, `if items:` when the container is. Same for strings: `if name:`
rejects an empty name but accepts `" "`.

## 2.5 Identity vs equality

Two comparison operators, two questions:

- `==` asks **same value?** — the `__eq__` of the two objects.
- `is` asks **same object?** — literally one entry in memory, one `id()`.

They usually agree, and that agreement is the trap:

```python
u, v = 256, 256
print(u is v)       # Output: True
u2, v2 = 257, 257
print(u2 is v2)     # Output: True in one file — False typed line by line in a REPL
print([1] == [1])   # Output: True
print([1] is [1])   # Output: False
print(None is None) # Output: True
```

Why the flip: CPython **caches small integers from −5 to 256** and interns
some strings, so `256` is always the same object while `257` is a fresh
allocation — unless the compiler folded both constants into one module, in
which case a file says `True` and the REPL says `False` for identical source.
Strings behave the same way:

```python
print("hello" is "hello")  # Output: True (interned) — plus SyntaxWarning: "is" with 'str' literal
a = "".join(["h", "e", "l", "l", "o"])
b = "".join(["h", "e", "l", "l", "o"])
print(a == b, a is b)      # Output: True False
```

Equal values, two objects, `is` says `False` — while for a cached int the
same test says `True` for reasons that have nothing to do with your logic. A
comparison whose answer depends on value size or interning cannot be trusted.

The rules that keep you out of it:

- **Use `==` for values.** Always: numbers, strings, lists, your own objects.
- **Use `is` for `None`.** `x == None` calls `__eq__`, which an object is
  free to redefine, while `x is None` cannot — and linters flag `== None`
  outright.
- **Use `is` for sentinels you created** — `_MISSING = object()` — where
  identity *is* the meaning rather than a proxy for value.
- **Never compare values with `is`,** and never write `257 is 257`: Python
  answers with `SyntaxWarning: "is" with 'int' literal. Did you mean "=="?`,
  which is as close to a scolding as the language gets.

`None is None` is always right because there is only one `None`. Everything
else, ask `==`.

## 2.6 The mutable default argument trap

Here is the gotcha that bites everyone in their first month — and the reason
the index promises it here.

Python evaluates a function's default arguments **once, at `def` time**, and
binds the result to the function object. Every call then reuses that same
bound object. If the default is a list, dict or set — anything mutable — the
function accumulates state across calls, forever, for every caller:

```python
def collect(item, acc=[]):
    acc.append(item)
    return acc

print(collect(1))   # Output: [1]
print(collect(2))   # Output: [1, 2]
print(collect(3))   # Output: [1, 2, 3]
```

Read that output again. The second call should have returned `[2]`. It
returned `[1, 2]` because `acc` is *the same list object* on every call — the
default was created once when the `def` line ran, and `append` edits it in
place. It passes testing if you called the function once, then shows up in
production as data leaking between requests, because the state lives on the
function object rather than in any variable you can see.

The fix is the standard idiom — use `None` as the marker for "nothing given",
and build the real default inside the body:

```python
def collect_ok(item, acc=None):
    if acc is None:
        acc = []
    acc.append(item)
    return acc

print(collect_ok(1))            # Output: [1]
print(collect_ok(2))            # Output: [2]
shared = []
print(collect_ok("x", shared))  # Output: ['x']
print(collect_ok("y", shared))  # Output: ['x', 'y']
```

Each call with no second argument gets a fresh list, while a caller who
passes their own list still gets the aliasing they asked for. Note the
near-miss people reach for instead: `acc = acc or []` looks equivalent and
isn't — an *explicitly passed* empty list is falsy, so `or` replaces it and
the caller's list never receives the append. Test for `None`, not for
emptiness.

The same one-time binding causes several other surprises. Class attribute
defaults are shared between instances the same way. A closure captures a
*variable*, not its value at `def` time, so a loop closing over the loop
variable hands every closure the final value. A module-level list you mutate
is state every import shares. All three are chapter 11's territory, with one
cause: **something was evaluated once and reused many times.** Now that you
can name it, you will spot it.

## 2.7 What all this costs you

No declarations means a real gain: less ceremony, fewer lines, faster
iteration. You can write a working script before a static-language project
has finished its imports, and refactoring internals never requires touching a
signature the compiler was policing.

The price is specific, not vague:

- **Errors move from build time to run time.** Nothing checks that `count`
  is an `int` until a line does arithmetic with it — possibly a line you did
  not touch, on data you did not test with.
- **Refactors get riskier.** Renaming a type's role across a large codebase
  has no compiler listing every call site that now passes the wrong thing.
- **Interfaces are implicit.** A function's contract lives in its docstring
  and your memory, not in a signature tooling can verify.

The discipline that keeps it manageable, in order of what it buys you:

1. **Small functions.** A ten-line function has one place where a type can
   go wrong, and the traceback points at it.
2. **Names that say the type.** `ids`, `counts`, `total_cents`, `raw_json` —
   the name is the hint the compiler would have given. `x`, `data`, `tmp` are
   how dynamic typing starts hurting.
3. **Type hints on public APIs.** Anything other people import gets
   `def total_cents(prices: list[int]) -> int:` so a checker can do the
   static pass for you (chapter 16).

None of this is optional politeness. It is what replaces the compiler you
gave up.

## Where this shows up in real projects

1. **Parsing config and request data** — `int(raw)` on values from a file, an
   environment variable or a JSON body; `ValueError` lands at the line, so
   that is where the `try/except` belongs.
2. **Money as `float`** — `0.1 + 0.2 != 0.3` in every ledger and price
   comparison; production systems keep `int` cents or `decimal.Decimal`.
3. **Shared mutable defaults in helpers** — `def get(key, cache={})` returns
   one cache for the whole process; under concurrent requests that is
   cross-user data leakage.
4. **`if x:` guards on possibly-zero values** — `if retries:` skipping the
   first attempt when retries is `0`, or `if price:` treating a free item as
   "no price". The branch reads fine and the semantics are wrong.
5. **Aliasing in data pipelines** — `rows2 = rows` then `rows2.sort()`
   reordering the caller's list; the fix is `list(rows)` or `sorted(rows)`,
   decided on purpose rather than by accident.
6. **`is` comparisons that pass locally and fail elsewhere** — a token or id
   check that works in the test suite and breaks on the next build; only
   interning and the small-int cache were holding it up.
7. **Text versus bytes at every I/O boundary** — a UTF-8 body decoded as
   ASCII, `str` and `bytes` refusing to concatenate; chapter 13 is mostly
   this seam.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `0.1 + 0.2 == 0.3` is `False` | `float` is IEEE 754 binary; `0.1` has no exact representation | Compare with a tolerance: `abs(a - b) < 1e-9` or `math.isclose(a, b)` |
| Mutating a "copy" changes the original | `b = a` copies the label, not the list — you made an alias | `b = a.copy()`, `b = list(a)`, or `copy.deepcopy` for nested data |
| `int("3.9")` raises `ValueError` | On text `int()` parses grammar; it never rounds a decimal string | `int(float("3.9"))`, and catch `ValueError` on untrusted input |
| `is` is `False` for strings or ints that look identical | `is` tests identity; the small-int cache (−5…256) and string interning cover only some values, and files and REPLs fold constants differently | `==` for values; `is` only for `None` and your own sentinels |
| `if count:` skips work when `count` is `0` | `0` is falsy — the test means "non-empty", not "present" | Say what you mean: `if count is not None:` or `if count > 0:` |
| Default list grows across calls | Defaults are evaluated once at `def` time and bound to the function | `def f(acc=None):` then `if acc is None: acc = []` |
| `bool("False")` is `True` | Any non-empty string is truthy, including `"0"` and `"False"` | Convert first: `raw.strip().lower() == "true"` |
| Totals drift by fractions of a cent | `float` rounds on every operation, so errors accumulate | Keep `int` cents, or `decimal.Decimal` when rounding is contractual |

## Practice

Work these in one scratch file, breaking each on purpose first.

1. Build §2.1's aliasing example (`a = [1, 2]`, `b = a`), run `a = a + [4]`
   and print `a`, `b`, `a is b`; then reset the alias and run `a += [4]`
   instead.
   **Observe:** the `+` version leaves `b` at `[1, 2]` and breaks `a is b`,
   while `+=` changes both names to `[1, 2, 4]` — one assignment form,
   opposite effects on every alias.
2. Print `2 ** 1000`, `0.1 + 0.2`, `0.1 + 0.2 == 0.3`, and
   `math.isclose(0.1 + 0.2, 0.3)`.
   **Observe:** all 302 digits print with no overflow, the float sum ends in
   `...00000004`, `==` gives `False`, `isclose` gives `True` — the tolerance
   is the comparison you meant.
3. Convert in every direction: `int("42")`, `int(3.9)`, `round(3.9)`,
   `int("3.9")`, `bool("")`, `bool("0")`, `bool("False")`.
   **Observe:** `int(3.9)` is `3` while `int("3.9")` raises
   `ValueError: invalid literal for int() with base 10: '3.9'`, and all three
   `bool` calls on text answer the same question — empty or not.
4. Run §2.6's `collect` twice, then `collect_ok` twice, then a version
   written as `acc = acc or []` with an explicit `[]` passed in.
   **Observe:** the buggy version returns `[1]` then `[1, 2]` from two
   independent calls, the `or` version silently drops the caller's empty
   list, and only the `is None` version is right both ways.
5. Compare identity and equality in one file: `256 is 256`, `257 is 257`,
   `u, v = 257, 257` then `u is v`, and equal `"".join(...)` strings tested
   with `==` and `is`; then type the `257` assignments line by line into the
   REPL.
   **Observe:** the file prints `True` for the 257 pair, the REPL prints
   `False`, `257 is 257` warns `SyntaxWarning: "is" with 'int' literal`, and
   equal strings can still be `is` `False` — identity is not equality.
6. Write `def show(count=0):` returning a message only `if count:`; call it
   as `show()` and as `show(0)`.
   **Observe:** both calls take the falsy branch even though a legitimate
   zero was supplied — the bug you write once and remember.

That loop — edit, run, read the error — is the feedback cycle of the
language, now pointed at values instead of the interpreter.

## Questions

1. Explain names-are-labels: what does `a = [1, 2]` then `b = a` do, what
   does `b.append(3)` change, and how does `a = [4, 5]` differ from
   `b += [5]` for every other name on that object?
2. Why is "variable" the wrong mental model in Python? What do `type()` and
   `id()` report, and what happens to the old object when you reassign a name
   to a different type?
3. Name the scalar types from §2.2 and the key trap for each: `int`
   overflow, `float` representation, `bool` arithmetic, `None` testing,
   `str` immutability, and the `str`/`bytes` boundary.
4. Why does `0.1 + 0.2 == 0.3` evaluate to `False`, and what are the two
   correct ways to compare computed floats?
5. What does dynamic typing change about *when* type errors are raised, and
   how do type hints and a checker recover part of what a static compiler
   would have given you?
6. Give the truthiness rule in full, and explain why `if count:` on a
   legitimate `0` is a bug rather than a style choice. What is each of
   `if count is not None:`, `if count > 0:` and `if items:` for?
7. State the mutable default argument rule, reproduce the output of
   `def f(x, acc=[])` called three times, give the correct fix, and say why
   `acc = acc or []` is not equivalent.

## Answers

1. `a = [1, 2]` creates one list and binds `a` to it; `b = a` binds `b` to
   that *same* object, so `b.append(3)` edits the shared list and `a` reads
   `[1, 2, 3]` — aliasing, with `a is b` still `True`. `a = [4, 5]` is
   rebinding: it builds a new list and moves only the label `a`, leaving `b`
   on the original. `b += [5]` is the opposite — it calls the in-place
   `__iadd__` on the shared object, so every other name sees that change too.

2. "Variable" implies a box whose contents you overwrite; Python names are
   labels attached to objects, so nothing is stored inside the name itself.
   `type(x)` reports the type of the object `x` currently points at, and
   `id(x)` reports CPython's address for that object — unique while it lives,
   reused after collection. Reassigning to another type converts nothing:
   `n = 10; n = "ten"` points `n` at a new `str`, and the `int` is freed
   once no name references it.

3. **`int`** never overflows — it grows to arbitrary precision, so
   `2 ** 1000` prints 302 digits instead of wrapping. **`float`** is IEEE 754
   binary, so `0.1 + 0.2` is `0.30000000000000004` and float equality needs
   a tolerance. **`bool`** subclasses `int` (`True + True` is `2`), handy in
   counters and hazardous where `False` and `0` must stay distinct.
   **`None`** is a singleton tested with `is None`, never `== None`.
   **`str`** is immutable, so every method returns a new string. **`bytes`**
   is raw binary and neither equals nor concatenates with `str`.

4. `float` stores values in binary (IEEE 754 double) and `0.1` is a
   repeating fraction there, so the stored value is slightly off; adding
   `0.2` lands on `0.30000000000000004`, not the same bit pattern as the
   literal `0.3`. Compare with a tolerance — `abs(a - b) < 1e-9`, or
   `math.isclose(a, b)` when relative error matters — or avoid floats for
   values that must be exact, such as money held in `int` cents or
   `decimal.Decimal`.

5. Static languages audit types when you build; Python checks at run time, so
   a wrong type raises `TypeError` only when the offending line executes —
   possibly on a path no test touched. Dynamic does not mean unchecked:
   objects still carry real types and Python still refuses implicit
   coercion. Type hints (`def f(x: int) -> str`) change nothing at run time;
   they let `mypy`, `pyright` or `ruff` run the static pass you gave up.

6. Falsy values are `0`, `0.0`, `0j`, `""`, `[]`, `{}`, `()`, `set()`,
   `None` and `False`; everything else is truthy — there is no third
   category. `if count:` therefore tests "non-zero and non-empty", so a
   legitimate `0` takes the wrong branch: a semantics bug, not a style one.
   Use `if count is not None:` for *absent versus present*, `if count > 0:`
   for *how many*, and `if items:` for "the container has anything in it".

7. Default arguments are evaluated once, when the `def` line runs, and bound
   to the function object — so a mutable default is one shared object across
   every call. `collect(1)`, `collect(2)`, `collect(3)` print `[1]`, then
   `[1, 2]`, then `[1, 2, 3]`. The fix is `def collect(item, acc=None):`
   with `if acc is None: acc = []`, giving each call a fresh list while still
   honoring a list the caller passes. `acc = acc or []` is not equivalent: an
   explicitly passed empty list is falsy, so `or` replaces it and the
   caller's list never receives the append.

## What you know now

- Names are labels on objects: assignment binds, reassignment rebinds, and
  mutation edits the shared object — so `a = b` aliases and `b.append(...)`
  shows up through `a`. `type()` reports the object's type, `id()` its
  address, and a name has no type of its own.
- The scalar types and their traps: `int` never overflows, `float` is binary
  and needs tolerant comparison, `bool` is an `int`, `None` is a singleton
  tested with `is`, `str` is immutable, `bytes` is not `str`.
- Dynamic typing moves type errors to run time and buys iteration speed;
  duck typing applies the same freedom to interfaces, and type hints
  (chapter 16) put an optional static check back on top.
- Explicit conversions are the only conversions: `int("42")`, `str(99)`,
  `int(3.9)` truncates, `int("3.9")` raises `ValueError`, and truthiness is
  a short falsy list plus everything else.
- `==` compares values and `is` compares identity; the small-int cache and
  string interning make `is` agree with `==` until they don't, so `is` is for
  `None` and sentinels only.
- Default arguments are evaluated once at `def` time — the mutable default
  trap — fixed with `acc=None` plus `if acc is None: acc = []`, and the same
  one-time binding explains shared class attributes and closure surprises
  (chapter 11).
- The discipline that replaces a compiler: small functions, names that say
  the type, and type hints on anything public.

Next: Operators and expressions — chapter 03: `/` versus `//`, comparison and
chaining, the walrus operator, and the overloading that makes `2 ** 3` and
`Point + Vector` the same idea.
