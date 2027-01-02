---
layout: default
title: Dicts, sets, and collections
parent: Python
nav_order: 10
---

# Dicts, sets, and collections

`dict` and `set` are the two containers Python leans on hardest — every
class and instance namespace is a dict, every `**kwargs` and JSON object
is a dict — and both are hash tables: average O(1) membership, keyed by
anything hashable. This chapter covers the guarantees those two make
(insertion order, set algebra), the hashability rule that decides what
can go in them, the three `collections` types you reach for daily
(`defaultdict`, `Counter`, `deque`), and the question the last section
answers directly: which container, and why. Keep `scratch.py` open; every
output is in the comments.

## 10.1 What `dict` actually guarantees

A dict is an insertion-ordered mapping. Since Python 3.7 that order is a
language guarantee, not an implementation detail: iteration order equals
the order keys were first inserted, and it survives every copy, every
`items()` pass and every `json.dumps` round trip:

```python
d = {"b": 1, "a": 2, "c": 3}
print(list(d))                                   # Output: ['b', 'a', 'c']
print(list(d.keys()), list(d.values()))          # Output: ['b', 'a', 'c'] [1, 2, 3]
print(sorted(d))                                 # Output: ['a', 'b', 'c']
print("a" in d, d["a"], d.get("zz"))             # Output: True 2 None
d["b"] = 9
print(list(d))                                   # Output: ['b', 'a', 'c'] — replace keeps position
del d["a"]
d["a"] = 0
print(list(d))                                   # Output: ['b', 'c', 'a'] — re-adding moves it to the end
```

Four separate facts live in that output:

- **Insertion order, not sorted order.** `list(d)` gives you the order
  keys arrived in; `sorted(d)` is a different, deliberate operation. If
  you want sorted, ask for sorted — dict will not do it behind your back.
- **Replacing a value does not move the key.** `d["b"] = 9` updates in
  place and keeps `b` first, because the *key's* position is what order
  describes.
- **Delete and re-add moves the key to the end.** This is the standard
  LRU trick: touching an entry by removing and re-inserting makes it most
  recently used (or use `OrderedDict.move_to_end`, §10.6).
- **`in` on a dict tests keys**, and `d[key]` raises `KeyError` while
  `d.get(key)` returns `None` — the choice between them is a real design
  decision (§10.2).

Order being guaranteed does not make a dict a sequence: you cannot index
by position (`d[0]` is a `KeyError`, not a lookup of the first key), and
`dict_keys` is a view, not a list — `d.keys()[0]` raises
`TypeError: 'dict_keys' object is not subscriptable`. Need positions?
`list(d)`, `sorted(d)` or `enumerate(d)`.

The other half of the guarantee is what order is *for*: nothing in a
dict's performance depends on it. Keys land in hash buckets internally,
lookups stay O(1) on average, and the visible order is a separate
promise layered on top — which is exactly why the order is insertion and
not, say, hash order.

## 10.2 The operations you actually use

Everyday dict work is a short list of moves. The lookup-with-default
pair:

```python
d = {"a": 1, "b": 2}
print(d.get("z", 0), d.get("z"))                  # Output: 0 None
print(d["a"])                                    # Output: 1
```

`d["a"]` when the key must exist — a missing key is a bug worth a
`KeyError` — and `d.get(key, default)` when absence is normal. The
subtle version: `get` cannot distinguish "missing" from "present with
value `None`", so for data where `None` is a legitimate value, use
`key in d` or `d[key]` inside a `try`, not `get`.

Views and merging:

```python
d = {"a": 1, "b": 2}
print({"a": 1} | {"b": 2})                       # Output: {'a': 1, 'b': 2}
print({"a": 1} | {"a": 9})                       # Output: {'a': 9} — right side wins
print(d.keys() & {"b", "q"})                    # Output: {'b'}
print({k: v for k, v in d.items() if v > 1})    # Output: {'b': 2}
```

`|` merges (3.9+) with the right operand winning on collisions; `&` on
**keys** returns the shared keys as a set — note that `&` and `-` work on
`dict_keys` views but *not* on dicts themselves:
`{"a": 1} & {"a": 2}` raises `TypeError: unsupported operand type(s)
for &: 'dict' and 'dict'` (only `|` and `|=` were added for dicts).
Comprehensions over `items()` are the idiomatic transform.

Accumulation, the pattern that appears in half of all scripts:

```python
counts = {}
for w in ["x", "y", "x"]:
    counts.setdefault(w, 0)
    counts[w] += 1

print(counts)                                   # Output: {'x': 2, 'y': 1}
```

`setdefault(key, default)` returns the existing value or installs and
returns `default` — one line instead of an `if key in counts` dance.
It reads clever and costs a double lookup, which is why §10.5's
`defaultdict(int)` and `Counter` exist for the hot versions of exactly
this loop.

And the trap that bites everyone once:

```python
v = dict.fromkeys(["a", "b"], [])
v["a"].append(1)
print(v)                                        # Output: {'a': [1], 'b': [1]}
```

`fromkeys` uses *one* object for every key, so both entries share the
same list. (Chapter 02's mutable-default-argument trap, wearing a
different hat.) The fix is a comprehension — `{k: [] for k in
["a", "b"]}` — which builds a fresh list per key. Same rule as always:
when a value is mutable, create it per entry.

## 10.3 Sets: membership math and algebra

A `set` is an unordered collection of unique, hashable elements with
O(1) average membership — the container to reach for when the question is
*"have I seen this?"*:

```python
A = {1, 2, 3, 4}
B = {3, 4, 5}
print(A | B, A & B, A - B, A ^ B)               # Output: {1, 2, 3, 4, 5} {3, 4} {1, 2} {1, 2, 5}
print(A.isdisjoint(B), A <= {1, 2, 3, 4, 5})    # Output: False True
print({1, 2} | {2, 3} == {1, 2, 3})             # Output: True
```

Read the operators as words: `|` union (either), `&` intersection
(both), `-` difference (in A but not B), `^` symmetric difference (in
exactly one). The comparisons `<=`, `>=` mean subset and superset, and
`isdisjoint` is the fast "do these share anything?" test that never
builds the intersection. All of them are expressed in C over hash tables,
so set algebra beats the equivalent nested loops by orders of magnitude.

Two construction habits. `{}` is an empty **dict** — the empty set is
`set()` — and duplicates vanish on the way in, which makes sets the
one-line deduplicator:

```python
seen = {"a", "b", "a", "c"}
print(seen)                                      # Output: {'a', 'b', 'c'} — order not guaranteed
ordered = list(dict.fromkeys(["x", "y", "x", "z"]))
print(ordered)                                   # Output: ['x', 'y', 'z']
```

Set literals give you *uniqueness*, not order: iteration order of a set
is deliberately unspecified and varies with element hashes and insertion
history, so never format output from a bare `set` and expect stable
results. When the list must be unique **and** ordered, dedupe through a
dict — insertion order preserved, O(n) — and that one-liner is worth
memorizing.

Membership cost is the reason sets exist. `x in list` is O(n) and walks
the whole list; `x in set` is O(1). A loop that checks membership against
a growing list turns quadratic — the classic "why is my script slow after
10k items" — and the fix is one line: keep a `seen = set()` beside the
list, check it, append to the list. Chapter 04's `for` loops and chapter
12's generators produce; sets remember.

## 10.4 Hashability: the rule behind keys and sets

Both containers are hash tables, so both demand the same thing of their
elements: a **hash** (stable for the object's lifetime) and an `__eq__`
that agrees with it — equal objects must hash equal. Built-ins that are
immutable satisfy it: `str`, `int`, `float`, `bool`, `tuple` (of
hashables), `frozenset`. Mutable containers refuse:

```python
try:
    {[1, 2]}
except TypeError as e:
    print(e)
try:
    {}[[1, 2]] = 1
except TypeError as e:
    print(e)

# Output: cannot use 'list' as a set element (unhashable type: 'list')
#         cannot use 'list' as a dict key (unhashable type: 'list')
```

(Older Pythons word both as `unhashable type: 'list'`; the rule is
unchanged.) The reason is mechanical: a dict mutates its keys' hash
buckets, so a key that could change its hash would silently disappear
from the bucket it was stored in. `dict` sidesteps this by never mutating
keys — it mutates the *values* behind them.

That is also why `frozenset` exists: an immutable set you can nest, use
as a dict key, or put inside a set:

```python
fs = frozenset([1, 2])
print(hash(fs) is not None, {fs, frozenset([1, 2])})
# Output: True {frozenset({1, 2})}
```

Two elements that hash equal collapse to one entry — the second
`frozenset([1, 2])` is the same member, so the set holds a single
element.

Your own classes are hashable by default (identity hash), until you opt
out. Dataclasses show the rule cleanly — defining `__eq__` without a
matching `__hash__` makes the class unhashable:

```python
from dataclasses import dataclass

@dataclass
class P:
    x: int

@dataclass(frozen=True)
class Q:
    x: int

try:
    {P(1)}
except TypeError as e:
    print(e)
print({Q(1)})

# Output: cannot use 'P' as a set element (unhashable type: 'P')
#         {Q(x=1)}
```

`P` compares by value but has no value-based hash (Python sets
`__hash__ = None` when you define `__eq__` without one, so equal objects
could land in different buckets). `frozen=True` restores both: value
equality *and* a value-based hash, which is exactly what a record used as
a dict key or set member needs. Chapter 06 covered the immutability half
of this; hashability is why it matters.

## 10.5 `defaultdict` and `Counter`

Two `collections` types rewrite the accumulation loop from §10.2 and
earn their import immediately.

`defaultdict(factory)` hands you a fresh value for any missing key —
no `if`, no `setdefault`, no double lookup:

```python
from collections import defaultdict

by_letter = defaultdict(list)
for word in ["alpha", "beta", "boat"]:
    by_letter[word[0]].append(word)

print(dict(by_letter))                           # Output: {'a': ['alpha'], 'b': ['beta', 'boat']}
print(by_letter["z"])                            # Output: [] — and now "z" exists, with a list in it
```

Grouping is one `append` per item. The factory runs per missing key
(`list`, `int`, `set`, `dict`, or your own callable), so there is no
shared-mutable-value problem — but note the side effect in the second
line: *reading* a missing key inserts it. If you only want a peek,
`by_letter.get("z")` returns `None` without creating anything.

`Counter` is a `defaultdict(int)` specialized for tallying, with the
reporting built in:

```python
from collections import Counter

c = Counter("mississippi")
print(c)                                        # Output: Counter({'i': 4, 's': 4, 'p': 2, 'm': 1})
print(c.most_common(2))                         # Output: [('i', 4), ('s', 4)]
print(sum(c.values()))                          # Output: 11
print(Counter(a=3, b=2) + Counter(a=1))         # Output: Counter({'a': 4, 'b': 2})
print(Counter("aab") - Counter("a"))            # Output: Counter({'a': 1, 'b': 1})
```

`most_common(n)` is the word-frequency report in one call (and an empty
list for `n=0`); the arithmetic operators add and subtract tallies, with
non-positive results dropped — which makes "which words appear in A but
not B" a subtraction. Counters also implement `&` (minimum) and `|`
(maximum) for the merge questions. Build one from any iterable, from
keyword arguments, or incrementally with `c[x] += 1` (it behaves like
`defaultdict(int)` for that pattern).

The choice between the three is mechanical: **manual `dict`** when the
logic is more than counting or grouping, **`defaultdict`** when you are
building lists/sets per key, **`Counter`** when you are tallying and
especially when you will ask "top N" or do arithmetic on the tallies.

## 10.6 `deque`, `OrderedDict`, and `namedtuple`

The rest of `collections` you will actually use, each one solving a
specific "a dict/list is wrong here" problem.

**`deque` — a list with both ends cheap.** Appending or popping at the
front of a list is O(n) (everything shifts); a `deque` makes both ends
O(1), and can cap its length so old entries fall off:

```python
from collections import deque

dq = deque(maxlen=3)
dq.extend([1, 2, 3])
dq.append(4)
print(dq)                                       # Output: deque([2, 3, 4], maxlen=3)
dq.appendleft(0)
print(dq)                                       # Output: deque([0, 2, 3], maxlen=3)
print(dq.popleft())                             # Output: 0
print(dq)                                       # Output: deque([2, 3], maxlen=3)
```

The `maxlen` is a sliding window: the oldest entry (`1`) was dropped the
moment `4` arrived, with no `if len(...) > 3` anywhere. `append`/
`popleft` give you a FIFO queue, `append`/`pop` a LRU cache's eviction
order, and `rotate(1)` (verified below) rotates in place:

```python
from collections import deque

r = deque([1, 2, 3, 4])
r.rotate(1)
print(r)                                       # Output: deque([4, 1, 2, 3])
```

**`OrderedDict` — when order is part of the data.** A plain `dict` is
already ordered, so reach for `OrderedDict` only for the two things a
dict does not offer: order-sensitive *equality* and `move_to_end`:

```python
from collections import OrderedDict

od = OrderedDict(a=1, b=2, c=3)
od.move_to_end("a")
print(list(od))                                 # Output: ['b', 'c', 'a']
print(OrderedDict(b=2, a=1) == {"b": 2, "a": 1})  # Output: True — dict equality ignores order
```

`OrderedDict(b=2, a=1) == OrderedDict(a=1, b=2)` is `False` — for an
ordered dict, order is part of identity — while comparing to a plain dict
ignores it. When your algorithm is an LRU cache or a recency list,
`move_to_end` is O(1) and the `del`-then-reinsert dance is not needed.

**`namedtuple` — a record you can index.** A tuple with named fields: no
`p[0]` guessing, and it stays immutable and hashable:

```python
from collections import namedtuple

Point = namedtuple("Point", ["x", "y"])
p = Point(1, 2)
print(p.x, p.y, p[1], p._asdict(), isinstance(p, tuple))
# Output: 1 2 2 {'x': 1, 'y': 2} True
```

Field access for readability, tuple indexing and unpacking for
compatibility (`x, y = p`), `_asdict()` for JSON, `_replace(x=9)` for a
copy with one change. For classes you also add methods to, chapter 06's
`@dataclass` is the better tool; `namedtuple` is for dumb records at the
boundary of a function.

## 10.7 Which container to reach for and why

The decision, in the order you should ask it:

1. **Looking values up by key?** → `dict`. It is the default container of
   Python for a reason: O(1) lookup, insertion order, and every framework
   configuration, JSON object and `**kwargs` in the language is one.
2. **Testing membership or enforcing uniqueness?** → `set`. If you find
   yourself writing `if x in collected` where `collected` is a list that
   grows, switch to a `set` now; keep a parallel `list` only when order
   also matters.
3. **Indexing by position, slicing, growing at the end?** → `list`. It
   is the sequence; everything else is a specialized answer to a problem
   lists solve badly.
4. **Queue or stack, especially at the front?** → `deque`. Front-insert
   is O(1), `maxlen` gives you a sliding window, and `rotate` handles
   round-robin.
5. **Tallying?** → `Counter` — if you will ask for top-N or do
   arithmetic on the counts. Grouping into lists/sets per key? →
   `defaultdict`. Anything richer → a plain `dict` with the logic spelled
   out.
6. **A fixed record passed around?** → `namedtuple` for dumb records at
   boundaries, `@dataclass` when there is behavior, `tuple` when position
   is enough.
7. **Immutable set used as a key or nested?** → `frozenset`. And when
   you need the *order* of a mapping to be part of its identity, or
   `move_to_end` for an LRU — only then `OrderedDict`.

The why underneath all seven: pick the container whose guarantee matches
the question. Dict guarantees key lookup and insertion order; set
guarantees uniqueness and O(1) membership; deque guarantees cheap ends;
Counter guarantees tallying operations. A container used for what it does
not guarantee — a list as a set, a dict as a queue, a set as an ordered
list — compiles, runs, and then costs you a debugging session.

## Where this shows up in real projects

1. **Config and API boundaries** — JSON objects decode to `dict`, query
   parameters become `dict`, `**kwargs` is a dict: nearly every function
   that talks to the outside world builds one, reads it with `get`, and
   merges it with `|`.
2. **Counting and grouping** — log lines by level, users by country,
   words by frequency: `Counter(...).most_common(3)` for reports and
   `defaultdict(list)` for grouping, replacing nested `if key in dict`
   ladders in every analytics script.
3. **Deduplication and tagging** — seen-IDs in a crawler (`seen = set()`),
   permission sets, tag collections, and `list(dict.fromkeys(xs))` when
   a unique-but-ordered list is the output format.
4. **Queues, caches and windows** — BFS in `deque`, LRU caches with
   `OrderedDict.move_to_end` plus `popitem(last=False)`, rate-limit
   windows capped by `maxlen`.
5. **Domain records** — rows from a query, `(x, y)` coordinates, CSV
   records as `namedtuple` fields: readable at the call site, tuples
   underneath, hashable for free.

## Common mistakes

- **Assuming set (or dict) iteration order is meaningful.** Set order is
  unspecified by design, so printed output and derived order change
  between runs. Fix: `sorted(my_set)` for display, `list(dict.fromkeys(xs))`
  for unique-but-ordered.
- **Using a list for membership tests.** `x in list` is O(n) and turns
  any loop quadratic past a few thousand items. Fix: a `set` beside the
  list — check the set, append to the list.
- **Mutable values in `dict.fromkeys` (or a shared default).**
  `dict.fromkeys(["a", "b"], [])` gives both keys the same list.
  Fix: `{k: [] for k in keys}` — a fresh object per entry.
- **`get` where absence must be distinguished from `None`.**
  `d.get(key)` returns `None` for a missing key *and* for a stored
  `None`. Fix: `key in d`, `d[key]` in a `try`, or a sentinel default.
- **Mutating a dict while iterating it.** `RuntimeError: dictionary
  changed size during iteration`. Fix: iterate a copy — `for k in
  list(d):` or `for k, v in list(d.items()):` — or build a new dict with
  a comprehension.
- **`{}` when you meant an empty set.** `{}` is a dict — `type({})` is
  `dict` — and the first `add` on it raises `AttributeError`. Fix:
  `set()`.
- **Expecting dict `&` or `-`.** Dicts support only `|` and `|=`;
  `{"a": 1} & {"a": 2}` raises `TypeError: unsupported operand type(s)
  for &: 'dict' and 'dict'`. Fix: `dict.keys() & other.keys()` for shared
  keys, or do the algebra on sets of keys.
- **Indexing a view.** `d.keys()[0]` raises `TypeError: 'dict_keys'
  object is not subscriptable`. Fix: `list(d)[0]`, `next(iter(d))` for
  the first key, `sorted(d)[0]` when you meant "smallest".
- **Reading a missing key on a `defaultdict` just to peek.**
  `by_letter["z"]` inserts `"z"` with an empty list, so counts and group
  keys accumulate entries nothing created. Fix: `.get(key)` for reads,
  `defaultdict` only in the writing loop.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **Order guarantees.** Run §10.1's `d`, then print `list(d)`,
   `sorted(d)`, `reversed(list(d))`, and replace `d["b"]` twice before
   re-reading the order; delete `d["c"]` and add it again.
   **Observe:** `['b', 'a', 'c']` insertion order, `['a', 'b', 'c']`
   sorted on request only, replacements not moving `b`, and `c` jumping
   to the end after delete-and-re-add — order belongs to key insertion,
   not to the values or the hashes.
2. **Lookup semantics.** Run §10.2's `get` examples with a dict that
   stores an explicit `None`: `d = {"a": None}`, then compare
   `d.get("a")`, `d.get("missing")`, `"a" in d`, and `d["missing"]`.
   **Observe:** `d.get("a")` and `d.get("missing")` both print `None`
   while `"a" in d` is `True` and `d["missing"]` raises `KeyError` —
   `get` cannot tell absent from stored-`None`, which is why `in` and
   `KeyError` are the honest spellings.
3. **Set algebra and dedupe.** Run §10.3's `A`/`B` block, then compute
   `(A | B) - (A & B)` (it should equal `A ^ B`), dedupe
   `["x", "y", "x"]` both ways, and check `type({})`.
   **Observe:** `{1, 2, 5}` from both expressions — the symmetric
   difference is union minus intersection — `['x', 'y']` from
   `dict.fromkeys` versus an unordered `{'x', 'y'}` from the set literal,
   and `dict` from `type({})`.
4. **Break hashability.** Run §10.4's list-key attempt and the
   `dataclass` pair, then try `{(1, [2])}` and `d = {}; d[Q(1)] = "ok"`
   with `Q` frozen.
   **Observe:** `TypeError` naming the unhashable member for the list
   cases, `TypeError` for the tuple containing a list (hashability is
   recursive), and the frozen `Q` succeeding as a dict key — value hash,
   value equality, both present.
5. **Counting three ways.** Run §10.2's `setdefault` loop, §10.5's
   `defaultdict` grouping and `Counter` block; then time all three on
   100 000 random words and ask `Counter` for `most_common(1)`.
   **Observe:** identical tallies from all three, `Counter` printing the
   top pair directly, and the manual dict paying for two lookups per
   item — the reason `Counter`/`defaultdict` exist.
6. **`deque` windows.** Run §10.6's `maxlen` deque and the `rotate`
   example, then push until the window rolls over five times and check
   `dq[0]` versus `dq[-1]`.
   **Observe:** `deque([2, 3, 4], maxlen=3)` after appending `4` — the
   oldest dropped automatically — `0` from `popleft`, and the window
   always holding exactly the last three values with no length checks in
   your code.
7. **Pick the container.** Implement the same word-frequency job three
   times: `dict` with `setdefault`, `defaultdict(int)`, `Counter`; then
   convert the result to a unique-ordered word list and to a
   `most_common(2)` report.
   **Observe:** the same numbers from all three, `list(dict.fromkeys(...))`
   preserving first-appearance order where a set would not, and the
   `Counter` version being the shortest *and* the one with an API for the
   report you actually wanted.

That loop — write it with a list, watch it go quadratic, swap in the
container whose guarantee fits — is chapter 01's feedback cycle pointed
at data structures: every `TypeError` here is Python telling you the
object is not hashable, not indexable, or not what the operator means.

## Questions

1. State the dict ordering guarantee precisely: since which version, what
   order does iteration follow, and what happens to a key's position on
   replace versus delete-and-re-add? What does the guarantee *not* give
   you (name two)?
2. `d.get(key)` versus `d[key]` versus `key in d`: what does each return
   or raise, and when is `get` actively wrong? Using a dict that stores
   `None`, show the ambiguity.
3. Give the four set operators and their English names, plus
   `isdisjoint` and the subset comparison. Why is `{}` a dict, and how do
   you dedupe a list while keeping its order?
4. State the hashability rule and explain mechanically why a mutable key
   cannot live in a dict. What are `frozenset`'s two jobs, and why does
   a `@dataclass` without `frozen=True` refuse to go in a set?
5. Compare the three tally/grouping tools — plain `dict` with
   `setdefault`, `defaultdict`, `Counter` — on lookup cost, side effects
   on read, and the operations each adds. What does `Counter.most_common`
   return for `n=0`?
6. What does `maxlen` do on a `deque`, and what happens to the oldest
   element when the window fills? When is `OrderedDict` still worth using
   given that plain dicts preserve insertion order, and what does
   `move_to_end` buy an LRU cache?
7. `namedtuple` versus `@dataclass`: what does each give you for
   `p.x`, `p[1]`, `p._asdict()` and hashing? Then give your seven-point
   container decision from §10.7 in one line each.

## Answers

1. Since Python 3.7, dict preserves **insertion order** as a language
   guarantee: iteration, `keys()`, `values()` and `items()` all follow
   the order keys were first inserted, and copies and JSON round trips
   keep it. Replacing a value (`d["b"] = 9`) does not move the key;
   deleting and re-inserting does — the entry goes to the end, which is
   the manual LRU trick. It does *not* give sorted order (ask with
   `sorted(d)`) and it does not give positional access: `d[0]` is a
   `KeyError`, and `dict` is still not a sequence.

2. `d[key]` returns the value or raises `KeyError` — the right spelling
   when absence is a bug. `key in d` returns `True`/`False` without
   raising — for branching. `d.get(key)` returns the value or `None`
   (or a supplied default) — for normal absence. It is wrong when `None`
   is a legitimate stored value: with `d = {"a": None}`,
   `d.get("a")` and `d.get("missing")` both print `None`, so the caller
   cannot tell "set to None" from "not set"; use `key in d` or `d[key]`
   in a `try` there.

3. `|` union (in either), `&` intersection (in both), `-` difference (in
   A, not B), `^` symmetric difference (in exactly one); `isdisjoint` is
   the fast "share nothing?" test and `<=` / `>=` mean subset /
   superset. `{}` is an empty **dict** — `{}` has dict syntax and
   `type({})` is `dict` — so an empty set is `set()`. Ordered dedupe is
   `list(dict.fromkeys(xs))`: dict keeps first-insertion order, so the
   result is unique *and* ordered, which a bare `set` cannot promise.

4. An element in a hash table needs a hash that stays valid while it is
   stored, and `__eq__` agreeing with it (equal ⇒ equal hash). A mutable
   key could change after insertion, move to a different bucket, and
   become unfindable — so Python refuses it up front with `TypeError`.
   `frozenset` is the immutable set: usable as a dict key/set element
   itself, and nestable inside sets and tuples. A plain `@dataclass`
   defines `__eq__` without a value-based `__hash__`, so Python sets
   `__hash__ = None` (equal objects would hash differently and vanish);
   `frozen=True` restores both, which is why `Q` enters the set and `P`
   does not.

5. Plain dict with `setdefault` is correct everywhere but pays two
   lookups per insert and reads require your own `if` — no side effects.
   `defaultdict(factory)` writes with zero branching, and its one quirk
   is on *read*: touching a missing key inserts it (use `.get` to peek).
   `Counter` is `defaultdict(int)` plus tally operations: `most_common`,
   `+`/`-` merging tallies, `&`/`|` as min/max — and `most_common(0)`
   returns `[]`. Choose manual dict for non-counting logic,
   `defaultdict` for grouping into lists/sets, `Counter` for tallying
   with reports.

6. `maxlen` caps a `deque`: when it is full, every append drops the
   oldest element automatically (`deque([2, 3, 4], maxlen=3)` after
   appending `4`), so no length checks live in your code — a sliding
   window. `OrderedDict` still earns its import when order is part of
   *identity* (`OrderedDict(b=2, a=1) == OrderedDict(a=1, b=2)` is
   `False`, while equality against a plain dict ignores order) and for
   `move_to_end(key)`, an O(1) recency update an LRU cache needs without
   delete-and-reinsert bookkeeping.

7. `namedtuple` gives both worlds: `p.x` and `p.y` for readability,
   `p[1]` and unpacking for tuple compatibility, `p._asdict()` for
   conversion, and it stays hashable because it is a tuple. A
   `@dataclass` gives you defaults, mutability (unless frozen), custom
   methods and generated `__repr__`/`__eq__`, but needs `frozen=True`
   to be hashable — it is the better choice for classes with behavior.
   Decision: key lookup → `dict`; membership/uniqueness → `set`;
   positional sequence → `list`; cheap ends/queue/window → `deque`;
   tallying → `Counter`, grouping → `defaultdict`, richer logic → plain
   `dict`; records → `namedtuple` at boundaries, `@dataclass` with
   behavior; nested/immutable set → `frozenset`; order-sensitive equality
   or `move_to_end` → `OrderedDict`.

## What you know now

- Dicts are insertion-ordered since 3.7 — order follows first
  insertion, survives replacement but resets on delete-and-re-add, gives
  no sorted or positional access, and `in` tests keys while `d[key]`
  raises `KeyError` and `d.get` collapses absence with stored `None`.
- Everyday dict work is `get` with defaults, `|` merging (right side
  wins), key-view algebra (`keys() & ...`), comprehensions over
  `items()`, and `setdefault` accumulation — with `dict.fromkeys`'s
  shared-mutable-value trap as the classic pitfall.
- Sets are unordered uniqueness machines: union/intersection/difference/
  symmetric difference as `|`, `&`, `-`, `^`, `isdisjoint` and subset
  comparisons, `set()` for the empty one, and `list(dict.fromkeys(xs))`
  when unique must also mean ordered.
- Hashability is the price of entry: immutable built-ins and tuples of
  them qualify, lists and dicts refuse with `TypeError`, dataclasses
  lose `__hash__` when they gain `__eq__` without `frozen=True`, and
  `frozenset` is the immutable set you can nest and key on.
- `defaultdict` writes groupings with no branching (but inserts on
  read), `Counter` adds `most_common` and tally arithmetic, and a plain
  dict with `setdefault` remains the right tool once the logic is more
  than counting.
- `deque` gives O(1) ends and `maxlen` windows, `OrderedDict` is for
  order-sensitive equality and `move_to_end`, and `namedtuple` is a
  hashable record with both field names and tuple indexing.
- The container decision follows the question — lookup, membership,
  position, queue, tally, record, immutability — and using a container
  for a guarantee it never made is how lists become quadratic and sets
  become unpredictable.

Next: Functions and lambdas — chapter 11: default arguments,
`*args`/`**kwargs`, closures, first-class functions, and `lambda` used
where it belongs.
