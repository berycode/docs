---
layout: default
title: Iterators and generators
parent: Python
nav_order: 12
---

# Iterators and generators

Every `for` loop you have ever written is the same six lines of protocol
under the hood: get an iterator, call `next()` until `StopIteration`,
stop. This chapter makes that protocol explicit, then introduces the
`yield` keyword that turns a function into a lazy sequence, then uses
the two ideas to build pipelines that process one item at a time — and
answers the design question laziness forces on you: when does it make
sense to produce nothing until someone asks? Keep `scratch.py` open;
every output is in the comments.

## 12.1 What `for` actually does

A `for` statement does three things, always: it calls `iter()` on the
thing being looped over to get an iterator, it calls `next()` on that
iterator repeatedly, and it treats `StopIteration` as the end. You can
write the same loop by hand and get identical behavior:

```python
class Countdown:
    def __init__(self, start):
        self.n = start

    def __iter__(self):
        return self

    def __next__(self):
        if self.n <= 0:
            raise StopIteration
        self.n -= 1
        return self.n + 1

for x in Countdown(3):
    print(x)

# Output: 3
#         2
#         1

it = iter(Countdown(3))
while True:
    try:
        x = next(it)
    except StopIteration:
        break
    print(x)

# Output: 3
#         2
#         1
```

Both spellings are the same machine. `iter(obj)` calls `obj.__iter__()`
and expects an iterator back; `next(it)` calls `it.__next__()`; when
`__next__` raises `StopIteration`, the `for` — or your `while` — ends.
Nothing else is involved: no indexing, no length, no special syntax.
That is why `for` works over dicts, sets, strings, files, generators,
`range`, objects you invent, and things you receive over a network —
they all speak this two-method protocol.

Built-ins demonstrate it directly:

```python
it = iter([10, 20])
print(next(it), next(it))        # Output: 10 20
try:
    next(it)
except StopIteration:
    print("StopIteration")       # Output: StopIteration
```

Two details worth pinning down now. First, `StopIteration` is an
ordinary exception — chapter 09's tree has it under `LookupError` —
which means `for` ends by *catching* it, and an accidental `StopIteration`
raised deep inside a loop body silently terminates that loop (a bug you
will meet once). Second, `range` is not a list of numbers: it is an
object that produces numbers on demand, which is why `range(10_000_000)`
costs nothing until you loop over it.

## 12.2 Iterables versus iterators

The distinction is small and everything follows from it:

- An **iterable** is anything `iter()` accepts — it implements
  `__iter__` and returns an *iterator*. Containers (`list`, `dict`,
  `set`, `str`), views, generators, files.
- An **iterator** is the thing that produces values — it implements
  `__next__` (and `__iter__` returning **itself**, which is what makes
  an iterator usable anywhere an iterable is expected).

```python
xs = [1, 2, 3]
it = iter(xs)
print(next(it), next(it))       # Output: 1 2
print(list(it))                 # Output: [3] — this iterator is spent
print(list(xs))                 # Output: [1, 2, 3] — the list restarts
print(it is xs)                 # Output: False
```

The container is reusable; the iterator is **one-shot**. Once an
iterator has raised `StopIteration`, every later `next()` raises it
again — it does not rewind. This is the difference between a
*vocabulary* and a *reader*: you can read the same book twice, but the
bookmark moves only forward. Everything built on the protocol inherits
the rule — `zip`, `map`, `filter`, `dict.keys()`, a generator, an open
file:

```python
z = zip([1, 2], ["a", "b"])
print(list(z), list(z))         # Output: [(1, 'a'), (2, 'b')] []
```

Type checks are available when you need them — the abstract base
classes from chapter 08 exist for exactly this:

```python
from collections.abc import Iterable, Iterator

print(isinstance([1], Iterable), isinstance([1], Iterator))   # Output: True False
print(isinstance((x for x in [1]), Iterator))                # Output: True
```

The practical rule: **write your functions to accept iterables, and
never hand the same iterator to two consumers.** A function that does
`for item in items` works on a list, a tuple, a dict, a set, a file or
a generator — take any iterable, return an iterable when it helps, and
convert with `list(...)` only when the caller genuinely needs length,
indexing or a second pass (§12.4).

## 12.3 `yield`: a function that pauses

A function containing `yield` does something strange the first time you
see it: calling it runs **no code at all**. It returns a *generator
object*, and the body executes only when someone calls `next()`:

```python
def countdown(n):
    while n > 0:
        yield n
        n -= 1

print(list(countdown(3)))       # Output: [3, 2, 1]
g = countdown(3)
print(next(g), next(g))         # Output: 3 2
print(list(g))                  # Output: [1]
```

Read `countdown(3)` as "a promise to produce numbers later". The first
`next()` runs the body from the top until the first `yield`, hands the
yielded value out, and **freezes** — local variables (`n`) stay alive in
the suspended frame. The next `next()` resumes immediately after that
`yield`, runs to the next one, freezes again. When the body falls off
the end, the generator raises `StopIteration` like any other iterator:

```python
def countdown(n):
    while n > 0:
        yield n
        n -= 1

g = countdown(1)
print(next(g))                  # Output: 1
try:
    next(g)
except StopIteration:
    print("done")               # Output: done
```

`return` inside a generator ends the iteration — the returned value
goes into `StopIteration.value` and is invisible to a `for` loop, so
use `return` for early exit, not for producing a result:

```python
def squares_until(nums, limit):
    for x in nums:
        if x * x > limit:
            return              # stop producing
        yield x * x

print(list(squares_until([1, 2, 3, 4], 10)))   # Output: [1, 4, 9]
```

The loop produced `1`, `4`, `9` and stopped when `16 > 10` — the
`return` cut the iteration short without a flag variable anywhere.

Generators are also first-class objects with methods: `g.close()`
injects `GeneratorExit` at the current `yield` (chapter 09's
hierarchy), `g.throw(SomeError)` raises inside the frame, and `g.send
(value)` hands a value back into a `yield` used as an input. Close and
throw are how context managers and `with` blocks get cleaned up;
`send` is for coroutines, which is chapter 14's territory. The
`try`/`finally` guarantee holds the same as everywhere else:

```python
def tally(items):
    total = 0
    try:
        for x in items:
            total += x
            yield total
    finally:
        print("generator closed")

g = tally([1, 2, 3])
print(next(g))
g.close()

# Output: 1
#         generator closed
```

Closing a generator runs its `finally` — which is why a generator that
holds a file, a lock or a database cursor can release it from inside
itself, no matter how the consumer stopped.

## 12.4 Laziness as a design tool

A list is eager: it builds every element before you see the first one.
A generator is lazy: it builds one element per `next()`, when asked. The
first consequence is that a generator can be infinite:

```python
import itertools

def naturals(start=0):
    n = start
    while True:
        yield n
        n += 1

print(list(itertools.islice(naturals(), 5)))   # Output: [0, 1, 2, 3, 4]
```

No list in the world holds the natural numbers; `islice` takes five and
stops, and `naturals()` never noticed. The second consequence is that
**nothing runs until someone pulls**:

```python
def noisy(x):
    print("produced", x)
    return x

gen = (noisy(x) for x in range(3))     # generator expression: no output yet
print("created")
print(next(gen))
print(list(gen))

# Output: created
#         produced 0
#         0
#         produced 1
#         produced 2
#         [1, 2]
```

Between `created` and the first `next(gen)` the loop body had not run
once. The third consequence is **early exit**: work that is never done
because the answer arrived first —

```python
def noisy(x):
    print("produced", x)
    return x

print(any(noisy(n) == 2 for n in range(5)))
# Output: produced 0
#         produced 1
#         produced 2
#         True
```

`any` stopped at `n == 2`; `produced 3` and `produced 4` never happened.
Multiply that by a log file of a billion lines and the `for` loop that
finds the first match reads one line, not a billion.

Laziness is a *design* decision, not only an optimization, because it
changes what you give up:

```python
g = (x * 2 for x in range(3))
try:
    len(g)
except TypeError as e:
    print(e)

# Output: object of type 'generator' has no len()
```

No length, no indexing, no slicing, no second pass, no mutation — a
generator is a stream, not a collection. So choose deliberately: a
**list** when you need `len()`, positions, membership you will repeat,
or to iterate twice; a **generator** when the data is large or
infinite, when consumers usually stop early, or when the pipeline is
clearer as stages than as nested comprehensions. When in doubt, build
the list — until a memory profile or an early-exit hot spot tells you
otherwise, in which case the swap to `yield` is local: change the
producer, keep the consumer.

## 12.5 Generator pipelines

Generators compose. Each stage is an ordinary function returning a
generator; each stage consumes one item, does its work, and passes the
result on — so the whole pipeline processes one item at a time, with
memory proportional to the number of stages rather than the size of the
data:

```python
def parse(rows):
    for row in rows:
        yield int(row)

def positives(nums):
    for n in nums:
        if n > 0:
            yield n

rows = ["3", "-1", "2"]
print(list(positives(parse(rows))))    # Output: [3, 2]
```

`parse(rows)` builds nothing; `positives(...)` builds nothing; only
`list(...)` at the end demands values, and each value travels the whole
path before the next one starts. Three spellings cover most pipelines,
and they are interchangeable:

```python
import itertools

words = ["the", "quick", "brown", "fox"]

upper_long = (w.upper() for w in words if len(w) > 3)      # generator expression
print(list(itertools.islice(upper_long, 2)))               # Output: ['QUICK', 'BROWN']
print(list(itertools.chain([1, 2], [3], [4, 5])))          # Output: [1, 2, 3, 4, 5]

squares_now = [x * x for x in range(6)]                    # list comprehension
print(squares_now)                                         # Output: [0, 1, 4, 9, 16, 25]
print(type((x for x in [])).__name__)                      # Output: generator
```

The decision is mechanical: a **generator expression** `( ... for ...)`
when the result is consumed once and immediately; a **list
comprehension** `[ ... for ... ]` when you need the whole list, its
length, or a second pass; a **`def` with `yield`** when the stage needs
several statements, an early `return` (§12.3), or a name you can call
twice. `itertools` supplies the stages everybody ends up writing by
hand — `chain` (concatenate), `islice` (take N), `zip_longest`,
`groupby` (input must be sorted), `accumulate`, `tee` (§12.6) — each
one a C-level loop over the same protocol.

Two properties of pipelines are worth knowing before you rely on them.
Exceptions surface late: a `ValueError` inside `parse` does not raise
when the pipeline is built, it raises when that item reaches it, so the
traceback names the stage and the item. And stages are single-use: a
generator expression consumed once is spent, so a pipeline built once
cannot be looped over twice — convert with `list(...)` at the end if
the caller wants a collection (§12.6).

## 12.6 Exhaustion and the one-shot traps

The single most common generator bug is treating an iterator as a
collection:

```python
g = (x * 2 for x in range(3))
print(list(g))                  # Output: [0, 2, 4]
print(list(g))                  # Output: []
```

The second `list(g)` is empty, not wrong: the generator raised
`StopIteration` on the first pass and will raise it forever. The same
trap hides inside two-consumer code:

```python
data = iter([1, 2, 3])
print(sum(data))                # Output: 6
print(list(data))               # Output: []
```

`sum` drained the iterator, so the next consumer sees nothing — and
because an iterator is also an iterable, the type system will not stop
you. The symptoms are distinctive: a pipeline that works the first time
and returns empty results afterwards, or a second loop body that never
runs. The fixes, in order of preference: iterate the *container* twice
instead of the iterator, build the list you need once (`items =
list(gen)`), or hand each consumer its own generator by calling the
factory again.

When you genuinely need two live views over one source, `itertools.tee`
makes independent iterators that share a buffer:

```python
import itertools

a, b = itertools.tee(range(3))
print(next(a), next(b))         # Output: 0 0
print(list(a), list(b))         # Output: [1, 2] [1, 2]
```

Each branch replays what it has not consumed yet — but if one branch
runs far ahead of the other, every skipped item is held in memory
until the laggard catches up, so `tee` is for *nearby* consumers, not
for keeping a snapshot forever.

The last one-shot trap is re-entering a generator you suspended in the
middle of cleanup. `g.close()` runs `finally` (§12.3); letting a
generator be garbage-collected does the same on CPython, but relying on
that means your file or lock release depends on the collector — so
always drive generators through `with` or `for` (which closes them on
every exit path), or call `close()` yourself when you stop early.

## 12.7 Classes that produce: when `yield` is not the shape

You do not need a class to be iterable — but sometimes you want one,
and `__iter__` can simply *be* a generator function. That single
combination gives you a reusable, stateless producer:

```python
import itertools

class Fib:
    def __iter__(self):
        a, b = 0, 1
        while True:
            yield a
            a, b = b, a + b

f = Fib()
print(list(itertools.islice(f, 8)))    # Output: [0, 1, 1, 2, 3, 5, 8, 13]
print(list(itertools.islice(f, 3)))    # Output: [0, 1, 1]
```

The class holds no state at all: every `iter(f)` starts a fresh
generator with fresh locals, so the object is infinitely iterable while
each pass is independent. This is the pattern for "sequence-like
things that are generated" — infinite streams, sliding windows,
re-iterable views.

A separate `__next__` class is the older, explicit shape, and it is
what you need when the *object itself* must be an iterator — when
callers will write `next(obj)`, when state must be shared across
passes, or when the protocol has to survive pickling and inspection:

```python
class Repeater:
    def __init__(self, value):
        self.value = value

    def __iter__(self):
        return RepeaterIter(self.value)

class RepeaterIter:
    def __init__(self, value):
        self.value = value

    def __next__(self):
        return self.value

r = iter(Repeater("x"))
print(next(r), next(r))         # Output: x x
```

Two classes look like ceremony for an infinite repeat, and it is: the
split exists so that `iter(r)` returns an independent iterator while
`r` itself stays re-usable (an object with `__next__` that also returns
`itself` from `__iter__` is single-pass, like §12.2's list iterator).
The rules of thumb: a `def` with `yield` inside `__iter__` for
re-iterable producers (90% of cases), a `__next__` method when you need
`next()` on the object, and a plain `def __iter__` yielding into a loop
when the data comes from somewhere else. Chapter 08's `Iterable`/
`Iterator` protocols are the same two methods — duck typing, not
inheritance: nothing needs to subclass `Iterator` to be one.

## Where this shows up in real projects

1. **Files and logs** — `for line in open(path)` reads one line at a
   time (chapter 13 does this properly with `with`), so a 40 GB log
   costs a buffer, not 40 GB; `islice` samples the first N lines.
2. **Data pipelines** — parse, filter, transform, aggregate as
   generator stages: ETL scripts, log processors, and database cursor
   iteration all produce lazily and consume one row at a time.
3. **Infinite and repeated streams** — retries with backoff, polling
   loops, `itertools.count`, game tick sources, `Fib`-style sequences:
   anything "endless but take a few" is a generator plus `islice`.
4. **Framework internals** — Django querysets are lazily evaluated
   iterators, Python's own `itertools`/`more-itertools` implement the
   common stages, and `yield from`/async generators (chapter 14) build
   on this exact protocol.
5. **Memory-conscious code** — replacing `[f(x) for x in huge]` with a
   generator expression when the consumer is a `for`, `any`, `sum` or
   `max` that stops early or streams: same code shape, one item in
   memory.

## Common mistakes

- **Consuming an iterator twice.** `list(gen)` a second time returns
  `[]`, and two consumers over one `iter(...)` means the second sees
  nothing. Fix: iterate the container, call the generator factory per
  consumer, or materialize once with `list(...)`.
- **Building a list when you only need the first match.** `[... ]`
  computes everything before your `if` sees row one. Fix: a generator
  expression plus `next(..., default)` or `any(...)` — work stops at
  the answer.
- **Forgetting that `yield` runs nothing at call time.** A generator
  with a `print` before the first `yield` prints nothing until the
  first `next()`; so do its side effects. Fix: remember it is a
  promise — trigger it with `for`, `list`, `next` or `islice`.
- **Returning a value from a generator expecting it back.** `return x`
  inside a generator stores `x` in `StopIteration.value`; a `for` loop
  discards it. Fix: `yield` the result, or use a plain function when
  you need the return value.
- **`StopIteration` escaping into a loop.** An accidental
  `StopIteration` raised inside a `for` body is caught by that loop and
  ends it silently. Fix: let real bugs raise their own exception type,
  and never call `next(it)` without handling exhaustion where exhaustion
  is not the expected outcome.
- **`tee` for snapshots.** One branch racing ahead buffers everything
  in memory — laziness defeated by buffering. Fix: `list(...)` if you
  wanted a snapshot; keep `tee` for two consumers that advance together.
- **Releasing resources from the collector.** A generator holding a
  file or lock relies on garbage collection if nobody closes it. Fix:
  drive it with `with`/`for`, or call `g.close()` on early exit —
  `finally` inside the generator then runs (§12.3).
- **Assuming generators have `len`, indexing, or order-independent
  reuse.** They are streams. Fix: `list(...)` when you need a
  collection's guarantees, and keep the generator where streaming is
  the point.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **Desugar a loop.** Run §12.1's `Countdown` under `for`, then
   replace it with the manual `iter`/`next`/`StopIteration` version,
   then delete the `if self.n <= 0` guard.
   **Observe:** `3 2 1` from both spellings — proof `for` is only
   `iter`/`next`/catch — and after deleting the guard, the loop never
   ends (or crashes on a negative start), which is exactly what
   `StopIteration` was preventing.
2. **One-shot versus reusable.** Run §12.2's list-iterator block and
   the `zip` block, then pass the same `iter(xs)` to two functions that
   each do `list(...)`.
   **Observe:** `1 2`, then `[3]` from the spent iterator while the
   list still yields `[1, 2, 3]`; `[(1, 'a'), (2, 'b')] []` from the
   double `zip`; and the second function receiving `[]` — the two-
   consumer bug reproduced on purpose.
3. **Pause and resume.** Run §12.3's `countdown`, then add a `print`
   at the top of the body and call `countdown(3)` without iterating;
   finally use `squares_until` with `limit=5`.
   **Observe:** `[3, 2, 1]` then `3 2` then `[1]` — one value per
   `next()`, state preserved between them — no output at all from the
   un-iterated call (the body never ran), and `[1, 4]` for
   `limit=5`, since `9 > 5` ends it at the third element.
4. **Prove laziness.** Run §12.4's `created`/`produced` block and the
   `any(noisy(...))` block, then swap `any(...)` for `all(noisy(n) < 9
   for n in range(5))` and try `len()` on a generator.
   **Observe:** `created` printed before any `produced` line, `any`
   stopping after `produced 2` (two iterations never happen), and
   `TypeError: object of type 'generator' has no len()` — laziness
   visible, and the collection guarantees it costs you.
5. **Build a pipeline.** Run §12.5's `parse`/`positives`, then add a
   third stage that squares the numbers and print intermediate types;
   convert the whole thing to one generator expression and compare.
   **Observe:** `[3, 2]` from the staged version, every stage a
   `generator` object that builds nothing until `list(...)` demands
   values, and the single-expression version producing the same result
   with the logic compressed — same protocol, three spellings.
6. **Break and repair reuse.** Run §12.6's exhausted-generator and
   two-consumer blocks, then fix the second by re-calling the factory
   (`iter([...])` again), and try `itertools.tee` with one branch fully
   consumed first.
   **Observe:** `[0, 2, 4] []` and `6 []` — emptiness, not an error,
   which is why this bug is quiet — then correct output from a fresh
   iterator, and `tee` replaying buffered items per branch.
7. **Re-iterable class.** Run §12.7's `Fib` twice and the `Repeater`
   pair, then break the contract on purpose: move `a, b` out of
   `__iter__` and into `Fib.__init__`, mutating `self` instead, and
   re-run both `islice` calls.
   **Observe:** `[0, 1, 1, 2, 3, 5, 8, 13]` then `[0, 1, 1]` from the
   original — fresh state per `__iter__`, so the object is infinitely
   re-iterable — then `[21, 34, 55]` from the broken version, where
   state on the object makes the second pass continue instead of
   restart, which is exactly the single-pass behavior §12.2 warns
   about.

That loop — iterate by hand, watch `StopIteration`, suspend with
`yield`, pull one value at a time — is chapter 01's feedback cycle
pointed at the protocol under every loop: once you can see the
`next()` calls, no `for` statement is ever opaque again.

## Questions

1. Write out exactly what a `for` statement does, in order, and
   reproduce §12.1's hand-written equivalent. Why does an exception
   raised *inside* a loop body sometimes end the loop silently, and
   what does that tell you about where `StopIteration` lives in the
   exception tree?
2. Define iterable and iterator, and state what `__iter__` returns in
   each case. Given §12.2, why is the container reusable and the
   iterator one-shot? What is the rule for accepting iterables in a
   function, and when must you convert with `list(...)`?
3. Describe what happens when you *call* a generator function versus
   when you call `next()` on the result. In §12.3, what is preserved
   between pauses, what does `list(g)` print after two `next()` calls,
   and why does `return` inside a generator not return a value to the
   caller?
4. What do `g.close()`, `g.throw(...)` and `g.send(...)` do? Using the
   `tally` example, explain why a generator's `finally` block runs on
   close and why that matters for resources.
5. State the three consequences of laziness from §12.4 (infinite
   streams, work deferred until pulled, early exit) with one example
   each. Then list four things a generator cannot do and say which
   container you choose when you need them.
6. Compare the three pipeline spellings in §12.5 — generator
   expression, list comprehension, `def` with `yield` — and give the
   decision rule for each. When does an exception in a stage surface,
   and why can a pipeline built once not be looped over twice?
7. Reproduce the two exhaustion bugs in §12.6 and give the fix for
   each. What does `itertools.tee` provide, what does it cost when one
   branch runs ahead, and when should a generator's resources be
   released instead of left to the collector?
8. Explain why a class whose `__iter__` is a generator function is
   re-iterable while an object with `__next__` is not. When do you
   still write a two-class iterator, and how do `Iterable`/`Iterator`
   fit into chapter 08's duck-typing story?

## Answers

1. A `for` statement: (a) calls `iter()` on the target, which calls
   `__iter__` and must return an iterator; (b) calls `next()` on it,
   which calls `__next__` and returns one value; (c) on
   `StopIteration`, ends the loop; otherwise (b) repeats. §12.1's
   `while True:` / `try:` / `next(it)` / `except StopIteration: break`
   is that sequence written out, and both print `3 2 1`. Because
   `for` ends by *catching* `StopIteration`, any other code in the loop
   that raises it — most commonly an unhandled `next()` — is caught by
   the same loop and terminates it with no error shown. `StopIteration`
   subclasses `LookupError` (chapter 09), an ordinary `Exception`.
2. An iterable implements `__iter__` and returns an iterator; an
   iterator implements `__next__` and returns **itself** from `__iter__`
   so it can be used where an iterable is expected. The list returns a
   *new* iterator each time `iter()` is called, so it restarts — hence
   `[1, 2, 3]` after the iterator printed `[3]`; the iterator holds one
   position and raises `StopIteration` forever afterwards, hence the
   empty second `list(z)`. Rule: accept any iterable (`for item in
   items`) and return iterables when it helps; convert with
   `list(...)` only when the caller needs `len`, indexing, mutation or
   a second pass.
3. Calling the generator function runs **no body**: it returns a
   generator object holding the frame's state. Each `next()` resumes
   after the last `yield`, runs to the next `yield`, and suspends —
   so locals (`n`) survive between pauses. In §12.3, after
   `g = countdown(3)` and two `next()` calls, `list(g)` prints `[1]`
   (only the third value remains). `return x` in a generator raises
   `StopIteration(x)` — the value goes to `.value` and `for` ignores
   it — which is why `return` is an early-exit tool and `yield` is the
   way to produce results.
4. `g.close()` raises `GeneratorExit` at the current `yield` and
   marks the generator closed; `g.throw(E)` raises `E` inside the frame
   at that point; `g.send(v)` resumes with the `yield` expression
   evaluating to `v` — the input half of coroutine-style generators
   (chapter 14). In `tally`, `g.close()` while suspended at `yield`
   unwinds through the `try` and runs the `finally`, printing
   `generator closed` — the same guarantee `with` gives, which is why
   a generator holding a file or lock can release it itself on any exit
   path.
5. Laziness means: **infinite streams** work (`naturals()` plus
   `islice(..., 5)` prints five values from a `while True` loop);
   **nothing runs until pulled** (`gen = (noisy(x) ...)` prints
   `created` with no `produced` lines until `next(gen)`); and **early
   exit** skips work (`any(noisy(n) == 2 ...)` never produces 3 or 4).
   A generator cannot be measured (`len` raises `TypeError`), indexed,
   sliced, iterated twice, or mutated — so choose a `list` when you
   need length, positions, repeated membership tests or a second pass,
   and keep the generator when streaming or early exit is the point.
6. A **generator expression** `(x for ...)` for a result consumed once
   and immediately; a **list comprehension** `[x for ...]` when you
   need the whole list, its length or reuse; a **`def` with `yield`**
   when the stage needs multiple statements, a named callable, or an
   early `return`. An exception inside a stage surfaces lazily — at
   the `next()` that pulls that item — so the traceback names the stage
   and item rather than appearing at pipeline construction. A
   pipeline's generators are one-shot, so a second pass raises
   `StopIteration` immediately: materialize with `list(...)` at the end
   if the caller will iterate again.
7. §12.6's bugs: `list(g)` twice gives `[0, 2, 4]` then `[]` because
   the generator is spent; `sum(data)` then `list(data)` gives `6` then
   `[]` because `sum` drained the shared iterator. Fixes: iterate the
   container instead of the iterator, materialize once with `list(...)`,
   or call the factory (`iter(...)`/the generator function) again per
   consumer. `itertools.tee` returns independent iterators sharing one
   source, replaying buffered items (§12.6: `0 0` then `[1, 2] [1, 2]`)
   — at the cost of holding everything one branch skips until the
   other consumes it, so it suits nearby consumers, not snapshots.
   Resource cleanup belongs in the generator's `finally`, triggered by
   `with`/`for` or an explicit `close()`, not by garbage collection.
8. A generator function inside `__iter__` builds a *fresh* frame on
   every call, so each `iter(f)` starts a new stream with new locals —
   `Fib` prints `[0, 1, 1, 2, 3, 5, 8, 13]` and then `[0, 1, 1]` —
   while the object itself keeps no state. An object with `__next__`
   that returns itself from `__iter__` holds one position, so it is
   single-pass like §12.2's list iterator. The two-class split
   (`Repeater`/`RepeaterIter`) exists when the object must stay
   re-usable while each `iter()` hands out an independent `__next__`
   consumer — or when callers need `next(obj)` directly. `Iterable`
   and `Iterator` are `collections.abc` protocols over those same two
   methods: structural, not inherited, exactly chapter 08's argument.

## What you know now

- `for` is three operations — `iter()`, repeated `next()`, and a catch
  of `StopIteration` — so anything with `__iter__`/`__next__` is
  loopable, and `range`/dicts/generators/your classes are all the same
  mechanism.
- Iterables restart; iterators are one-shot. Containers return a fresh
  iterator per `iter()`, spent iterators return nothing forever, and
  the function-writing rule is "accept iterables, give each consumer
  its own source, `list(...)` only when collection guarantees are
  needed".
- A generator function returns immediately without running, and each
  `next()` runs to the next `yield` with its locals preserved;
  `return` ends the iteration, `close()`/`throw()` inject exceptions,
  and `finally` releases resources on every exit path.
- Laziness buys infinite streams, deferred work and early exit — and
  costs `len`, indexing, second passes and mutation, which is the
  list-versus-generator decision in one sentence.
- Pipelines compose as stages of generators; generator expressions,
  list comprehensions and `def`+`yield` are three spellings chosen by
  how many statements you need and whether the result is consumed
  once; `itertools` supplies the common stages.
- Exhaustion is quiet, not loud: double consumption returns empty
  results instead of raising, so fix it with fresh factories,
  containers or one `list(...)` — and reach for `tee` only when both
  consumers advance together.
- Classes can produce too: `__iter__` as a generator function gives
  re-iterable streams, a `__next__` class gives single-pass iterators,
  and `Iterable`/`Iterator` check structure rather than inheritance.

Next: Files and serialization — chapter 13: text vs bytes, `pathlib`,
`json`/`csv`, context managers around I/O, and getting data out of your
program and back in.
