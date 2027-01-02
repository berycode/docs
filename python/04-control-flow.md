---
layout: default
title: Control flow
parent: Python
nav_order: 4
---

# Control flow

Everything you have written so far runs top to bottom. This chapter is where
it stops: `if` chooses, `for` repeats over anything iterable, `while`
repeats until a condition changes — and each statement hides a decision most
people get wrong at least once: an `if` on a truthy-looking zero, a `for`
whose `else` never means what you think, a `match` case that captures
everything instead of comparing anything.

The statements, then the models under them: what a condition really asks,
what `for` does to the object on its right, why `range` costs almost nothing,
exactly when a loop's `else` runs, and how `match` turns a decision chain
into patterns. Keep `scratch.py` open — outputs are in the comments, and the
surprising ones are the point.

## 4.1 `if`, `elif`, and what a condition really asks

An `if` evaluates the expression after it and asks *is this truthy?* It does
not ask "is this a boolean" or "does this name exist" — and
[chapter 02](02-types-and-variables.md) §2.4 already gave the whole rule:
`0`, `0.0`, `0j`, `""`, `[]`, `{}`, `()`, `set()`, `None` and `False` are
falsy, everything else is truthy. Nothing is converted on the way. The two
bugs living in that sentence:

```python
count = 0
if count:
    print("has items")
else:
    print("empty or zero")
# Output: empty or zero

flag = [1, 2]
print(flag == True)          # Output: False — truthy, but not equal to True
if flag:
    print("truthy branch")
# Output: truthy branch
```

`if count:` means "non-empty and non-zero", so a legitimate zero takes the
wrong branch — [chapter 02](02-types-and-variables.md) called that a
semantics bug rather than a style choice. `flag == True` asks a *narrower*
question than `if flag:` too: `2 == True` is `False` while `if 2:` takes the
branch, because `bool` subclasses `int`. Rules: `if flag:` for truthiness;
`if flag is True:` only when a real `bool` is promised (a config flag, a
keyword-only argument); never `if flag == True` — linters flag it before you
run it.

`elif` is a chain: conditions tried in order, the first true one wins, the
rest never touched. A condition with a side effect proves it — with `probe`
printing `testing {n}` before returning, an `if probe(0) == 0:` /
`elif probe(1) == 1:` chain prints `testing 0` then `zero` and **never
reaches `probe(1)`**. That is the short-circuit guarantee
[chapter 03](03-operators-and-expressions.md) §3.3 showed for `and` and
`or`, stretched across statements. So a condition may safely have side
effects, and **the order of your branches is part of your logic**: specific
tests before general ones, or the later ones are unreachable.

Chained versus nested: an `elif` chain is *one decision with several
answers*; a nested `if` is *an answer that opens a second, independent
decision*. Flatten independent tests with `and` or chapter 03's chained
comparison — `0 <= x < 10` is one condition instead of two nested, middle
operand evaluated once. Keep real nesting for genuinely dependent decisions:
the file exists, then only then, is it readable. §4.6 turns this into a
style.

## 4.2 `for` over anything: the iterator protocol

There is no `for (i = 0; i < n; i++)` in Python and no separate `foreach`
either. One loop, and it works on anything iterable. What `for x in obj:`
does, every single time: call `iter(obj)` for an iterator; call `next(it)`
on each pass, binding the result to `x`; stop when `next()` raises
`StopIteration`, which `for` catches as the normal end. You can drive the
same machine by hand:

```python
it = iter("abc")
print(next(it))              # Output: a
print(next(it))              # Output: b
print(next(it))              # Output: c
try:
    next(it)
except StopIteration:
    print("StopIteration")
# Output: StopIteration
```

`StopIteration` is not an error inside a `for` loop — it *is* the
end-of-input signal, which is also why raising it from your own code ends
any loop iterating you.

Anything supplying `__iter__` qualifies: `list`, `tuple`, `str`, `dict`,
`set`, `range`, open files, generators, and your own classes:

```python
class Countdown:
    def __init__(self, start):
        self.start = start

    def __iter__(self):
        n = self.start
        while n > 0:
            yield n
            n -= 1

print(list(Countdown(3)))    # Output: [3, 2, 1]
```

This is [chapter 01](01-what-python-actually-is.md)'s duck typing aimed at
loops, and [chapter 03](03-operators-and-expressions.md)'s "operators are
method calls" one level down: `x in obj` calls `__contains__`, `iter(obj)`
calls `__iter__`. Implement the protocol once and every loop, comprehension
and `in` test in the language works on your object — no type declared
anywhere, which is chapter 02's bargain.

Strings yield characters, dicts yield **keys**, open files yield lines. The
three helpers you will use constantly:

```python
sizes = {"shirt": 42, "shoes": 40}
for k, v in sizes.items():
    print(k, v)
# Output: shirt 42
#         shoes 40

for i, name in enumerate(["a", "b"], start=1):
    print(i, name)
# Output: 1 a
#         2 b

`enumerate` for positions, `zip` for sequences that belong together —
`for a, b in zip(xs, ys)` walks two sequences with no index variable — and
both are iterable themselves, so they compose with `for` and
comprehensions alike.

Two facts about the loop variable: it is an ordinary name rebound on every
pass (labels, not boxes — [chapter 02](02-types-and-variables.md) §2.1), and
it survives the loop holding the last value — `for x in range(3): pass`
leaves `x` bound to `2`. And the loop reads the sequence *as it goes*, so
mutating what you iterate rewrites the remaining work mid-flight — the exact
failure sits in the mistakes table.

## 4.3 `range` is not a list

`range` looks like a list in every snippet you have met and is not one. It
is a small immutable sequence that computes its members on demand — three
integers of state (start, stop, step) however long the sequence:

```python
r = range(10)
print(type(r))              # Output: <class 'range'>
print(len(r))               # Output: 10
print(r[0], r[-1])          # Output: 0 9
print(list(range(2, 10, 3)))   # Output: [2, 5, 8]
print(3 in r)               # Output: True
```

The three-argument form is `range(start, stop, step)`: stop is exclusive,
the half-open convention of `1 < x < 10` from
[chapter 03](03-operators-and-expressions.md) §3.2, and a negative step
walks backwards:

```python
print(list(range(5, 0, -1)))   # Output: [5, 4, 3, 2, 1]
```

Laziness is the point:

```python
big = range(10 ** 9)
print(len(big))             # Output: 1000000000
print(big[999999999])       # Output: 999999999
```

A billion elements, no billion-element anything: `len` and indexing are
arithmetic on the stored bounds, and `list(big)` is the line that goes
looking for a gigabyte. Python 3's `range` is a full sequence — `len`,
indexing, `in`, slicing — while staying lazy; materialization happens only
when you ask, which is almost always `list(range(...))`.

Loop over numbers when the *number* is the subject: batch starts
(`range(0, len(rows), 100)`), retries, countdowns. When you need positions
beside elements, `enumerate(items)` replaces `range(len(items))`, which is
usually a smell — a second index variable and a subscript for a job the
iterator already does.

## 4.4 `while`: loops driven by a condition

`for` answers "over what?"; `while` answers "until when?". The condition is
tested before every pass, so a `while` needs two things: a condition that
starts true, and a body that moves it toward false:

```python
attempts = 0
while attempts < 3:
    attempts += 1
print(attempts)             # Output: 3
```

Miss the second requirement and the loop runs until someone stops it —
Ctrl+C raises `KeyboardInterrupt`, a job never finishes, a test suite hangs.
So every `while` you write should be answerable with *what changes here?*:
`attempts += 1`, `n -= 1`, `line = f.readline()`. If the honest answer is
"nothing", you have an infinite loop with extra steps.

When the exit belongs in the middle rather than the top — read until EOF, a
menu until quit — the shape is `while True:` with a `break`:

```python
commands = iter(["look", "quit", "never runs"])
while True:
    cmd = next(commands, None)
    if cmd is None or cmd == "quit":
        break
    print(cmd)
# Output: look
```

`while True:` is not an infinite loop; it is a loop whose exit moved to
where the decision actually is, and it stops you duplicating the body's work
in the condition line. The compact version you met in
[chapter 03](03-operators-and-expressions.md) §3.4 — the walrus names the
thing the condition tests:

```python
lines = iter(["first", "second", "last"])
while (line := next(lines, None)) is not None:
    print(line)
# Output: first
#         second
#         last
```

The decision rule: **`for` when you have an iterable, `while` when you have
a condition.** A collection, a file, a generator — hand it to `for` and let
the iterator count. A flag, a deadline, a number of attempts — `while` names
it directly.

## 4.5 `break`, `continue`, and the `else` everyone misreads

`break` exits the **innermost** loop it sits in — one level, no matter how
many loops enclose it. `continue` skips the rest of the current pass and
asks for the next one:

```python
total = 0
for n in range(10):
    if n % 2:
        continue             # odd: skip the addition
    if total > 10:
        break                # done accumulating
    total += n
print(total)                 # Output: 12
```

```python
for i in range(2):
    for j in range(3):
        if j == 1:
            break
        print(i, j)
# Output: 0 0
#         1 0
```

That second block is where "my break didn't work" comes from: the outer
loop happily continued after the inner one broke. One `break`, one level —
the whole rule.

Now the misread. `break` has a partner: a loop can carry an `else` clause,
and **the `else` runs when the loop ends without a `break`** — the iterator
ran out, or the `while` condition went false. It is not the counterpart of
`if`, and it does not mean "the body never ran":

```python
for n in range(3):
    if n == 5:
        break
    print(n)
else:
    print("no break")
# Output: 0
#         1
#         2
#         no break

for n in range(3):
    if n == 1:
        break
    print(n)
else:
    print("no break")
# Output: 0
```

Same structure, one `break` added, and the second loop's `else` never ran.
`while ... else` obeys the identical rule: break out of the countdown in
§4.4 and its `else` is skipped; let the condition go false and it runs.

Where the clause earns its keep — the search, where "found" is a `break` and
"not found" is the normal end of the scan:

```python
def smallest_divisor(n):
    for d in range(2, n):
        if n % d == 0:
            break
    else:
        return None
    return d

print(smallest_divisor(15))  # Output: 3
print(smallest_divisor(7))   # Output: None
```

Read it as: *scan; if something breaks the scan, the answer is on the line
after the loop; if the scan completes, nothing matched.* The `found`-flag
alternative separates the question from the answer by five lines and invites
the version where one path forgets to set the flag. When the loop is short,
skip the `else` and `return` from inside it — §4.6's guard style.

Two more statements that do nothing, on purpose: `pass` is a no-op body —
it exists because chapter 01 established that indentation is syntax, so a
header line needs something indented under it — and `...`, which is not a
comment at all but the singleton `Ellipsis` (`print(type(...))` gives
`<class 'ellipsis'>`), the conventional body for stubs, protocol methods and
`if TYPE_CHECKING:` blocks, where it reads as "deliberately empty" to tools.
Neither belongs under an `except`: chapter 01 quoted the Zen line about
errors passing silently, and `except: pass` is the direct violation —
chapter 09 owns the fix.

## 4.6 Guard style: flatten before you nest

Nesting is the tax `if` charges, and the style that keeps functions readable
pays it early: **handle every bad or uninteresting case first, with `return`
or `raise`, and leave one happy path at the bottom, flush left.**

```python
def total_price(cart, discount=0.0):
    if not cart:
        return 0.0
    if not 0 <= discount <= 1:
        raise ValueError("discount must be between 0 and 1")
    gross = sum(item["price"] * item["qty"] for item in cart)
    return gross * (1 - discount)

print(total_price([{"price": 10, "qty": 2}]))       # Output: 20.0
print(total_price([{"price": 10, "qty": 2}], 0.5))  # Output: 10.0
print(total_price([]))                              # Output: 0.0
```

Every guard answers one question and leaves. Nothing is indented under an
`if` except code that cannot run any other way, so a reader never holds two
conditions at once — the nested version keeps "is the cart empty?" alive
while the discount logic is read, and "both" while the total is read. The
same shape works as a ladder of `if`s that each return — price `0` →
`"free"`, under `10` → `"cheap"`, negative → `"invalid"` — with one indent
level, the fallback last, and no way for two branches to run.

When *not* to flatten: when the second decision genuinely depends on the
first — the file exists, then open it, then is it readable. That nesting is
information. The smell is nesting *independent* tests, and the fix is `and`,
the chained comparison of §4.1, or an early return. Chapter 03's conditional
expression is the same idea for a one-line decision, and §4.7 gives the job
a third spelling.

## 4.7 Structural pattern matching: `match` and `case`

`match` (Python 3.10, PEP 634) takes an expression and tries its cases
against it, top to bottom:

```python
def handle(value):
    match value:
        case 0:
            return "zero"
        case "x":
            return "the string x"
        case other:
            return f"captured {other}"

print(handle(0))            # Output: zero
print(handle("x"))          # Output: the string x
print(handle("y"))          # Output: captured y
print(handle(42))           # Output: captured 42
```

Three rules first. **First match wins** — evaluation stops there. **No
fallthrough**: unlike C's `switch`, a case cannot spill into the next, so
there is no `break` to forget at a branch's end. **If nothing matches,
nothing runs** — a `match` holding only `case 1:` fed `999` prints nothing.
A trailing `case _:` says "everything else", to the interpreter and to the
reader.

**Literal versus capture — the `x` against `"x"` distinction.** A literal in
a pattern (`0`, `"x"`, `None`, `True`) compares the subject by value. A bare
name is not a comparison at all: it is a *capture* pattern that matches
anything and binds the name to it. Put it first and it swallows every
subject, making every case below dead code — and when Python can prove
that, it refuses to compile. This is the trap with constants:

```python
STATUS_OK = "ok"

def check(code):
    match code:
        case STATUS_OK:      # a bare name: a CAPTURE, not a comparison
            return "always this"
        case _:
            return "never"

# Output: SyntaxError: name capture 'STATUS_OK' makes remaining patterns unreachable
```

A bare name **never looks anything up** — `case STATUS_OK:` captures
regardless of the global behind it; with the wildcard following, Python
proves that case can never run and refuses to compile the file. Drop the
wildcard and it compiles — then matches everything: `check("anything")` and
`check(0)` both return `always this`. To compare against a resolved object
you need a *value pattern*: a dotted name. With
`mod = types.SimpleNamespace(STATUS_OK="ok")`, `case mod.STATUS_OK:`
resolves the attribute and compares by value — it matches `"ok"` and
rejects `"nope"`, where the bare name matches everything. In practice:
match the literal (`case "ok":`) or an `Enum` member through a dotted
name, and keep bare captures for the catch-all.

**Guards** add an `if` after the pattern — the pattern does the structure,
the guard does the arithmetic:

```python
def classify(n):
    match n:
        case x if x < 0:
            return "negative"
        case 0:
            return "zero"
        case x:
            return "positive"

print(classify(-5), classify(0), classify(7))
# Output: negative zero positive
```

**Sequence patterns** destructure lists and tuples, with the length checked
exactly unless you say otherwise:

```python
def point(p):
    match p:
        case [0, 0]:
            return "origin"
        case [x, y]:
            return f"({x}, {y})"
        case _:
            return "not a 2-element list"

print(point([0, 0]))        # Output: origin
print(point([3, 4]))        # Output: (3, 4)
print(point([1, 2, 3]))     # Output: not a 2-element list
```

`*rest` is the only way to be variable-length: `case [a, b, *rest]:` matches
`[1, 2, 3, 4]` and gives `(1, 2, [3, 4])`, while plain `[x, y]` demands
exactly two. Counterintuitive detail: **`str` and `bytes` are not sequence
patterns** — `case [a, b]:` does not match `"ab"` (it does match `(1, 2)`),
because text is matched as a literal instead.

**Mapping patterns** match dicts by key and ignore extra keys by default:

```python
def route(msg):
    match msg:
        case {"action": "move", "to": [x, y]}:
            return f"move ({x}, {y})"
        case {"action": "quit"}:
            return "bye"
        case _:
            return "unknown"

print(route({"action": "move", "to": [1, 2]}))   # Output: move (1, 2)
print(route({"action": "quit"}))                 # Output: bye
print(route({"action": "jump"}))                 # Output: unknown
```

Keys must be literals or value patterns; values are patterns themselves, so
`"to": [x, y]` runs a sequence pattern against the value — and
`{"action": "quit", "code": 0}` still matches `case {"action": "quit"}:`.
`**rest` collects what is left.

Two smaller spellings: or-patterns (`case "y" | "Y":` — any of them) and the
wildcard `_`, which matches anything and **binds nothing** (read it
afterwards and you get `NameError`). Class patterns go further — checking
`isinstance`, then matching named attributes: `case Point(x=0, y=0):` needs
no `__match_args__` in the keyword form, and chapter 06 owns the data model
behind it.

**When `match` beats `if`/`elif`:** when the subject has *shape* — nested
tuples, dicts, objects — and the cases are structural rather than scalar. A
chat payload needs a key present, a `str` value and a non-empty body; with
`match` that is one line per case — `case {"type": "msg", "from": str(u),
"body": str(b)} if b:` returning `f"{u}: {b}"`, then the same shape without
the body returning `f"{u}: (empty)"` — plus `case _:` for a payload that is
not a message. The `if`/`elif` version needs two subscripts and a guard per
branch and still has no place for that last case. Reach for `match` from
three structural shapes upward, or whenever you are decoding a protocol;
keep `if`/`elif` for scalar comparisons, boolean logic with `and`/`or`, and
conditions no pattern can express — `match` on three plain integers is
ceremony, not structure.

## Where this shows up in real projects

1. **Dispatching on event shapes** — a webhook handler matching JSON
   payloads (`{"type": "payment", ...}`), a CLI routing subcommands, a
   visitor walking an AST: `match` states the protocol, and the wildcard
   case is where unknown input is rejected instead of ignored.
2. **Search and validation loops** — the first duplicate row, the first bad
   record, a free slot: `break` when you find it, `return None` from the
   loop's `else`, or an early `return`.
3. **Reading until a sentinel** — `while True:` + `break` over lines,
   socket chunks or user input, and the walrus form
   `while (line := f.readline()):` for anything handing you values until
   it stops.
4. **Guard clauses at API boundaries** — `if not cart: return 0.0`,
   `if not 0 <= i < len(rows): raise ...`, `if raw is None: ...` before
   real work: what keeps functions one indent deep.
5. **Batching and paired iteration** — `range(0, len(rows), 100)` for
   chunks, `enumerate` for position-dependent formatting, `zip` for two
   sequences with no index variable.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `if flag == True` misses what `if flag:` accepts | `== True` compares by value: `2 == True` and `[1, 2] == True` are `False`, though both truthy | `if flag:`; `if flag is True:` only for promised `bool`s |
| `if count:` takes the wrong branch when `count` is `0` | `0` is falsy: the test means "non-empty", not "present" (chapter 02) | `if count > 0:` for quantity, `if count is not None:` for absence |
| Elements skipped while removing from the list you iterate | iteration walks by position; removals shift later elements left under the cursor | build a new list (`[x for x in xs if keep(x)]`) or iterate a copy |
| `break` "doesn't stop the loop" | it exits only the **innermost** loop; the outer keeps going | `return` from a helper function, or a flag the outer loop checks |
| The loop's `else` runs at the wrong time — or never | it means "ended with no `break`", not "the body never ran" | read it as *if the loop finishes normally*; when in doubt, `return` from inside |
| A `while` loop runs forever | the body never changes what the condition reads | make it move the condition (`attempts += 1`, `line = next(...)`); Ctrl+C raises `KeyboardInterrupt` |
| `case STATUS_OK:` matches every input | a bare name is a capture pattern — it never looks up the constant | match a literal (`case "ok":`) or a dotted value pattern (`case mod.STATUS_OK:`) |
| `0.1 + 0.2 == 0.3` is `False` inside a condition | computed floats are never exact (chapters 02 and 03) | `math.isclose(a, b)` or `abs(a - b) < 1e-9` |
| A `match` silently does nothing | no case matched and there is no wildcard | finish with `case _:` (or `case _: raise ValueError(...)`) so unknown input is loud |
| Five levels of indentation in one function | independent tests nested instead of chained | guard clauses and early returns (§4.6), `and` or a chained comparison |

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **Truthiness lab.** Run `if count:` with `count = 0`; print
   `[1, 2] == True`, `2 == True`, `1 == True`; try `if "0": print("yes")`.
   **Observe:** `empty or zero`; the truthy list fails `== True` while
   `if flag:` takes the branch; `2 == True` is `False`, `1 == True` is
   `True`; `"0"` is truthy.
2. **Hand-drive the protocol.** Call `next()` on `iter("abc")` four times,
   catching `StopIteration` last; type §4.2's `Countdown` and run
   `list(Countdown(3))`.
   **Observe:** `a b c` then `StopIteration` — `for` catches it for you —
   and the class iterates as `[3, 2, 1]` from `__iter__` alone.
3. **Range lab.** Print `list(range(5))`, `list(range(1, 10, 2))`,
   `list(range(5, 0, -1))`, `len(range(10 ** 9))`,
   `range(10 ** 9)[999999999]`, `3 in range(10)`.
   **Observe:** `[0, 1, 2, 3, 4]`, `[1, 3, 5, 7, 9]`, `[5, 4, 3, 2, 1]`,
   then `1000000000` and `999999999` from three stored integers.
4. **Break, continue, else.** Run §4.5's `total` loop, the nested `break`
   loop, both `for`/`else` loops, and `smallest_divisor` for `15` and `7`.
   **Observe:** `12`; only the inner loop stops (`0 0`, `1 0`); the first
   `else` prints `no break`, the second is skipped; divisors `3` and `None`.
5. **While lab.** Run the attempts counter, the `while True:` loop and the
   walrus reader; delete `attempts += 1` and interrupt with Ctrl+C.
   **Observe:** `3`, `look`, `first second last` — and without the
   increment the loop never ends until `KeyboardInterrupt`.
6. **Mutation trap.** Iterate `words = ["alpha", "beta", "gamma"]`,
   appending each to `seen`, and `words.remove("gamma")` at `"beta"`;
   print both lists.
   **Observe:** `seen` is `['alpha', 'beta']` — `gamma` was never visited,
   because removal shifted the list under the cursor.
7. **Match lab.** Run `handle`, the constant `check`, `classify`, `point`,
   `route` with an extra key, and a wildcard-less `match` fed an unmatched
   value.
   **Observe:** `zero / the string x / captured y / captured 42`; the file
   fails with `SyntaxError: name capture 'STATUS_OK' makes remaining
   patterns unreachable`; `negative zero positive`;
   `origin / (3, 4) / not a 2-element list`; the extra-key payload prints
   `bye`; the wildcard-less `match` prints nothing.

That loop — edit, run, read the output — is chapter 01's feedback cycle,
now pointed at decisions instead of the interpreter.

## Questions

1. What does `if` evaluate? Give the full falsy list, say why `if count:`
   on a legitimate `0` is a bug rather than a style choice, and why
   `if flag == True` accepts less than `if flag:`.
2. Walk `for x in obj` through the iterator protocol: the three steps, what
   `StopIteration` is and who catches it, and what an object must
   implement. Why can `for` run over your own class with no type declared?
3. What is `range` physically? Give its three-argument form and half-open
   convention, prove the laziness of `range(10 ** 9)`, and say when `range`
   beats `enumerate` or plain iteration.
4. State the exact semantics of `else` on `for` and on `while`. Reproduce
   §4.5's two three-iteration loops, and explain why
   `smallest_divisor(7)` returns `None` while `smallest_divisor(15)`
   returns `3`.
5. What are `break` and `continue`, and what is the rule for nested loops?
   When is `while True:` with a `break` right, and what must every `while`
   body guarantee?
6. Separate the four `match` pattern kinds — literal, capture, value,
   wildcard. Why does `case STATUS_OK:` never compare against the constant,
   what does `case x if x > 0:` add, and how do sequence and mapping
   patterns differ?
7. Compare nested `if`, `if`/`elif` and `match`: when does each earn its
   keep, what does guard style do for readability, and what does a `match`
   with no matching case actually do?

## Answers

1. `if` evaluates its condition and asks *is this truthy?* — no conversion
   for you to inspect. Falsy: `0`, `0.0`, `0j`, `""`, `[]`, `{}`, `()`,
   `set()`, `None`, `False`; everything else truthy. So `if count:` on a
   legitimate `0` tests "non-empty and non-zero" when you meant "present" —
   use `if count > 0:` for quantity, `if count is not None:` for absence.
   `if flag == True` compares by value: `[1, 2] == True` and `2 == True`
   are `False` though both truthy, so `if flag:` asks what you meant and
   `if flag is True:` is the strict form.

2. `for x in obj` calls `iter(obj)` once, then `next(it)` per pass binding
   to `x`, and stops when `next()` raises `StopIteration` — caught by `for`
   as the normal end, so the exception is a termination signal, not a
   failure. An object is iterable if it provides `__iter__` returning an
   iterator (which needs `__next__`): `list`, `str`, `dict`, `range`, open
   files, and `Countdown`, whose `__iter__` is a generator. Nothing is
   declared — the loop finds the protocol by calling the method: chapter
   01's duck typing, chapter 03's "operators are method calls".

3. `range` stores three integers — start, stop, step — and computes
   elements on demand: `range(10 ** 9)` answers `len()` with
   `1000000000` and `big[999999999]` with `999999999`, holding no
   billion-element data; only `list(big)` asks for a gigabyte. The form is
   `range(start, stop, step)`, stop exclusive (the `1 < x < 10`
   convention), a negative step walking backwards. Use `range` when the
   number is the subject, `enumerate` for positions beside elements, plain
   iteration otherwise: `for i in range(len(items))` is a smell.

4. `break` ends the innermost enclosing loop and skips its `else`;
   `continue` skips the rest of the pass. Loop `else` runs **when the loop
   finishes without a `break`** — iterator exhausted, or `while` condition
   false — not when the body never ran. The first §4.5 loop never breaks:
   `0 1 2` then `no break`; the second breaks at `n == 1`, prints `0`,
   skips its `else`. `smallest_divisor(15)` breaks on `d == 3` and returns
   `3`; `smallest_divisor(7)` finds none, the loop completes, the `else`
   runs, and it returns `None`.

5. `break` exits only its own loop — the outer keeps going, hence `0 0`
   then `1 0`; `continue` starts the next pass (the total loop skips odds
   and stops at `12`). `while True:` + `break` fits when the exit belongs
   mid-body — EOF, quit a menu — instead of duplicating the body's work in
   the header, as the command loop printing only `look` shows. Every
   `while` body must change something the condition reads
   (`attempts += 1`, `line = next(...)`); if nothing changes, Ctrl+C's
   `KeyboardInterrupt` is the way out.

6. **Literal** patterns (`0`, `"x"`, `None`) compare by value; **capture**
   patterns are bare names matching *anything* and binding it, so `case x:`
   swallows every subject; **value** patterns are dotted names
   (`mod.STATUS_OK`) resolving an object to compare against; **wildcard**
   `_` matches anything and binds nothing (`NameError` if you read it).
   `case STATUS_OK:` is therefore a capture — bare names never look up
   constants — which Python proves with
   `SyntaxError: name capture 'STATUS_OK' makes remaining patterns
   unreachable`. `case x if x > 0:` adds a guard: the pattern does the
   structure, the `if` adds arithmetic. Sequence patterns (`[a, b, *rest]`)
   demand exact length unless `*` appears and exclude `str`/`bytes`;
   mapping patterns match keys (extra keys ignored, `**rest` collects).

7. Nested `if` is for dependent decisions (exists → open → readable) where
   the indentation carries meaning; `elif` is one decision with mutually
   exclusive answers, first match wins, better for scalars; `match` earns
   its keep from three structural shapes upward — nested tuples, dicts,
   objects — destructuring and testing in one line while forcing the
   "everything else" case into view. Guard style keeps functions flat by
   returning or raising on the bad cases first (§4.6). A `match` with no
   matching case and no `case _:` runs *nothing* — hence the wildcard, or
   an explicit raise, as the last line.

## What you know now

- `if` tests truthiness, nothing else: falsy is `0`, `0.0`, `0j`, `""`,
  `[]`, `{}`, `()`, `set()`, `None`, `False` — so `if count:` on a zero is
  wrong, `if flag == True` too narrow, and `elif` chains are
  first-match-wins with later conditions untouched.
- `for` drives the iterator protocol — `iter()` once, `next()` per pass,
  `StopIteration` as the end — so lists, strings, dicts, files, `range`
  and your own `__iter__` objects share one loop, with `enumerate` and
  `zip` covering positions and pairs.
- `range` is a lazy three-integer sequence: `len(range(10 ** 9))` is a
  billion with no list anywhere, stop is exclusive, negative steps walk
  backwards, and `range` belongs where the number is the subject.
- `while` loops until a condition changes, so the body must move it;
  `while True:` + `break` puts the exit where the decision is, and the
  walrus form reads until a sentinel.
- `break` leaves only the innermost loop, `continue` skips one pass, and
  loop `else` runs **when the loop ends without `break`** — the search
  idiom's "not found" path, and the classic misread of the chapter.
- `pass` and `...` are deliberate no-ops for empty blocks and stubs;
  neither has any business under an `except`.
- Guard style — return or raise on the bad cases first — flattens
  functions; `match`/`case` adds literal, capture, value, sequence,
  mapping, or and wildcard patterns plus guards, with no fallthrough and
  no silent no-match once you write `case _:`.

Next: Sequences and strings — chapter 05: `list` versus `tuple`, slicing,
f-strings, and the mutability line that decides what can be a dict key.
