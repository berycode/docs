---
layout: default
title: Operators and expressions
parent: Python
nav_order: 3
---

# Operators and expressions

The operator set is small and familiar — arithmetic, comparison, logic, one
conditional form — and most of it behaves as it does in C, Java or
JavaScript. Four rules do not: `/` never truncates, `//` floors instead of
rounding toward zero, comparisons chain (`1 < x < 10` is a legal line, not
a typo), and `and`/`or` hand back operands instead of `True` and `False`.
Each produces wrong answers without raising a single error.

This chapter covers what the operators actually do, which surprises come
from the grammar rather than from arithmetic, and the precedence that
changes what a line means. It ends with a claim that reorganizes how you
read code: every operator is a method call — `"ab" * 3` is `__mul__` in
disguise, which is also what lets your own class work with `+`.
Keep `scratch.py` open. Every snippet runs as written on Python 3.14,
outputs are in the comments, and the `TypeError` lines matter as much as
the ones that print numbers.

## 3.1 Arithmetic that differs from other languages

`+`, `-` and `*` behave as you expect. Three operators do not, plus one
precedence rule that catches people who type fast.

**`/` always divides.** There is no integer division spelled `/` — the slash
is *true division* and always produces a `float`:

```python
print(7 / 2)              # Output: 3.5
print(-7 / 2)             # Output: -3.5
```

C's `7 / 2` is `3`; here both signs keep their fraction. If you want
truncation toward zero, ask for it: `int(a / b)` — and
[chapter 02](02-types-and-variables.md) settled that `int()` truncates
toward zero, so `int(-7 / 2)` is `-3`.

**`//` floors, it does not truncate.** Floor division rounds toward
*negative infinity*, so negatives differ from every C-style language:

```python
print(7 // 2)             # Output: 3
print(-7 // 2)            # Output: -4   — not -3
print(divmod(-7, 2))      # Output: (-4, 1)
```

`-7 // 2` is `-4` because `-4 * 2 = -8` leaves a remainder of `1`. C's
`-7 / 2 == -3` truncates toward zero; Python chose consistency with `%`
instead.

**`%` follows the divisor's sign** — C's remainder carries the dividend's:

```python
print(-7 % 2)             # Output: 1
print(7 % -2)             # Output: -1
print(-7 % -2)            # Output: -1
```

With a positive divisor `%` is never negative, so wrap-around math
(`day % 7`, `i % len(ring)`) needs no `((x % n) + n) % n` repair. The two
rules above are one rule: floor and remainder fall out of the same rounding,

```python
a, b = -7, 2
print(a == (a // b) * b + a % b)   # Output: True
```

holding for every `a` and non-zero `b`. `divmod(a, b)` returns that pair in
one call.

**`**` binds tighter than unary minus.** `-2 ** 2` is `-4`, not `4`:

```python
print(-2 ** 2)            # Output: -4
print((-2) ** 2)          # Output: 4
print(2 ** -2)            # Output: 0.25  — the RIGHT side may be unary
```

Parenthesize any base that can be negative.

**Overflow does not exist** — chapter 02 showed `2 ** 1000` printing 302
digits, so counters grow instead of wrapping negative. Finally the
augmented forms `+= -= *= /= //= %= **=`, all meaning `x = x op y` with
the left side evaluated once:

```python
total = 10
total += 5
print(total)              # Output: 15
total //= 4
print(total)              # Output: 3
```

Why `x += 1` and `a += [1]` differ is a method question — §3.5 answers it.

## 3.2 Comparisons chain

A comparison need not produce a `bool` on the spot; a line of them reads
as a whole:

```python
x = 5
print(1 < x < 10)         # Output: True
print(3 < x < 4)          # Output: False
print(0 <= x <= 0)        # Output: False
print(5 == 5 == 5)        # Output: True
```
`1 < x < 10` means exactly `(1 < x) and (x < 10)`, with the middle operand
evaluated **once**. The same line in C parses as `(1 < x) < 10` — `0` or
`1`, both less than `10`, so *always true*. Java refuses to compile the
shape. Python gives the mathematical meaning, side effects included:

```python
count = 0
def f():
    global count
    count += 1
    return 5

print(1 < f() < 10)       # Output: True
print(count)              # Output: 1 — spelled out with `and` it would be 2
```

`<=` chains with `==` — boundary checks read `if 0 <= retries <= 3:` or
`if start <= i < end:` — and the chain is half-open: `1 < x < 10` excludes
both endpoints.
`not` binds tighter than `and` and `or`, looser than `==`:

```python
a, b = 0, 5
print(not a == b)         # Output: True   — not (a == b)
print(not a or b)         # Output: True   — (not a) or b
print(not (a or b))       # Output: False
print(not a and b)        # Output: 5      — (not a) and b
print(not (a and b))      # Output: True
```

Membership is a comparison too — `in` / `not in` on strings, lists, sets
and dict keys:

```python
print("ell" in "hello")   # Output: True
print(2 in [1, 2, 3])     # Output: True
print("a" in {"a": 1})    # Output: True   — dict membership tests KEYS
print(4 not in [1, 2, 3]) # Output: True
```

What Python refuses is comparing unrelated types —
[chapter 01](01-what-python-actually-is.md) called this the strong-typing
line:

```python
print(1 < "a")
# Output: TypeError: '<' not supported between instances of 'int' and 'str'
```

That error is a ghost from Python 2, where `1 < "a"` quietly evaluated to
`True`. Python 3 removed the ordering; convert on purpose (`int(raw)`) or
refuse the data.
Finally, floats: chapter 02 showed `0.1 + 0.2 == 0.3` is `False`, and `==`
on computed floats asks the wrong question:

```python
import math
print(0.1 + 0.2 == 0.3)             # Output: False
print(0.1 + 0.2 > 0.3)              # Output: True
print(math.isclose(0.1 + 0.2, 0.3)) # Output: True
```

Two floats can differ in the last bits and both be the number you meant, so
float equality is a tolerance: `math.isclose(a, b)`, or `abs(a - b) < 1e-9`.
`==` stays right for ints and strings.

## 3.3 and / or / not return values, not booleans

Most languages' `&&` and `||` yield `true` or `false`. Python's `and` and
`or` yield *operands* — the first truthy one, or the last — and
short-circuit while doing it:

| Expression | Result | Why |
| --- | --- | --- |
| `"hello" or "world"` | `"hello"` | left is truthy, returned as-is |
| `"" or "world"` | `"world"` | left is falsy, `or` falls through |
| `7 and 8` | `8` | left is truthy, so the answer is the right side |
| `0 and 8` | `0` | left is falsy, returned without touching the right |
| `not ""` | `True` | `not` is the only one that always returns a bool |

```python
print("hello" or "world")   # Output: hello
print("" or "world")        # Output: world
print(7 and 8)              # Output: 8
print(0 and 8)              # Output: 0
print(type("a" or "b"))     # Output: <class 'str'> — an operand, not bool
```
Short-circuiting is a guarantee: the right side of `or` runs only when the
left was falsy, of `and` only when it was truthy. Guards depend on that
order —

```python
print(True or 1 / 0)        # Output: True  — the right side never runs
print(False and 1 / 0)      # Output: False
```

which is why `data and data["key"]` is a safe one-liner: the second half
never runs when the first half is empty.

The idiom everywhere is a default:
```python
name = ""
print(name or "anonymous")  # Output: anonymous
```

and the bug hiding inside it:

```python
retries = 0
retries = retries or 3
print(retries)              # Output: 3 — a legitimate zero, overwritten
```

`or` does not ask "is this `None`?" — it asks "is this truthy?". Chapter
02's falsy list is the whole story: `0`, `0.0`, `""`, `[]`, `{}`, `None`
and `False` all take the default, including valid answers — `retries` of
`0` means "no retries left" and becomes `3`. Test the absence you mean
instead: `retries = 3 if retries is None else retries`. Keep `a or b` for
when every falsy value should genuinely be replaced.

## 3.4 The conditional expression and the walrus

The conditional expression is the ternary spelled backwards:

```python
n = 7
label = "item" if n == 1 else "items"
print(f"{n} {label}")                # Output: 7 items
```

The condition runs first, then exactly one branch — the other is never
touched:

```python
print("yes" if True else 1 / 0)      # Output: yes — the else branch never runs
```

Nesting reads right to left:

```python
n = 0
kind = "pos" if n > 0 else "neg" if n < 0 else "zero"
print(kind)                          # Output: zero
```

One nested level on a single line is fine; three is an `if`/`elif` chain —
chapter 04 owns that.

Then `:=`, the assignment expression (the walrus): it evaluates the right
side, binds it to a name, and *is* that value — one step instead of two:

```python
lines = iter(["first", "second", "last"])
while (line := next(lines, None)) is not None:
    print(line)
# Output: first
# Output: second
# Output: last
```

Without it the assignment would have to happen *inside* the condition,
which cannot be written. The parentheses are not decoration either: a bare
`y := f(x)` line is a `SyntaxError`.

In comprehensions the walrus exists to avoid computing twice:

```python
vals = [1, -2, 3, -4, 5]
print([y for v in vals if (y := abs(v)) > 2])  # Output: [3, 4, 5]
print(y)                                       # Output: 5 — y escaped the comprehension
```

Filtering on `abs(v)` and returning `abs(v)` would call it twice per
accepted item; the walrus names the intermediate once. And `y` survives the
comprehension: `:=` binds in the *containing* scope, not the
comprehension's private one — before the walrus, getting an intermediate
out meant a side list outside it, so now the leak exists whether you wanted
it or not.

When *not* to use it: `if (a := f(x)) and (b := g(a)) and b > 3:` is a line
you will re-read every time you touch the file; a second named intermediate
belongs in an `if` block inside a loop — chapter 04 has the syntax.

## 3.5 Operators are method calls

Every operator is syntax sugar for a method on the operand's type:

```python
print("ab" * 3)            # Output: ababab    — str.__mul__
print([1] + [2])           # Output: [1, 2]    — list.__add__
print(2 ** 10)             # Output: 1024      — int.__pow__
print("a" + 1)
# Output: TypeError: can only concatenate str (not "int") to str
```

The last line is `"a".__add__(1)` refusing the `int`; Python reports the
refusal. Define those methods on your own class and the operators start
working:

```python
class Vector:
    def __init__(self, x, y):
        self.x = x
        self.y = y

    def __add__(self, other):
        if not isinstance(other, Vector):
            return NotImplemented
        return Vector(self.x + other.x, self.y + other.y)

    def __mul__(self, k):
        if not isinstance(k, (int, float)):
            return NotImplemented
        return Vector(self.x * k, self.y * k)

    def __eq__(self, other):
        if not isinstance(other, Vector):
            return NotImplemented
        return (self.x, self.y) == (other.x, other.y)

    def __repr__(self):
        return f"Vector({self.x}, {self.y})"

print(Vector(1, 2) + Vector(3, 4))   # Output: Vector(4, 6)
print(Vector(1, 2) * 3)              # Output: Vector(3, 6)
print(Vector(1, 2) == Vector(1, 2))  # Output: True
print(Vector(1, 2) + 1)
# Output: TypeError: unsupported operand type(s) for +: 'Vector' and 'int'
```

Two details matter. Returning `NotImplemented` — the singleton, not an
exception — says "my type doesn't handle this", letting Python try the other
side before it gives up with the message above. `__repr__` is why
`print(Vector(...))` shows `Vector(4, 6)` rather than
`<Vector object at 0x...>`: `__repr__` is the developer-facing form
(containers and tracebacks use it), `__str__` the display form, with
`__repr__` as fallback. Chapter 06 owns the dunder tour.
`+=` is a method call too: `x += y` tries `x.__iadd__(y)` (in place,
mutating) and falls back to `x = x.__add__(y)` (new object, rebinding) when
the type has no `__iadd__`:

```python
x = 2
y = x
x += 1
print(x, y, x is y)        # Output: 3 2 False — int has no __iadd__; the label moved

a = [1, 2]
b = a
a += [3]
print(a, b, a is b)        # Output: [1, 2, 3] [1, 2, 3] True — list.__iadd__ mutated
```

Same operator, opposite outcomes, decided by which method exists —
chapter 02's aliasing trap, now with a mechanism.

Comparisons are methods too: `==` is `__eq__`, `<` is `__lt__`. Supply
`__eq__` plus one ordering and `functools.total_ordering` derives every
other comparison — the machinery under `list.sort()`.

## 3.6 Precedence, parentheses, and the assignments around them

You do not need the table memorized — notice when two operators meet on
one line without parentheses, then add them. The slice that matters,
loosest to tightest:

| Level | Operators | What it changes |
| --- | --- | --- |
| 1 | `=` `+=` `-=` `//=` … | right side fully computed first; `a = b = 0` runs right to left |
| 2 | `or` | returns operands (§3.3) |
| 3 | `and` | |
| 4 | `not x` | `not a and b` is `(not a) and b` |
| 5 | `< <= == != in is` | chains; `not a == b` is `not (a == b)` |
| 6 | `\|` `^` `&` `<<` `>>` | bitwise (§3.7) |
| 7 | `+` `-` | |
| 8 | `*` `/` `//` `%` | `2 + 3 * 4` is 14 |
| 9 | unary `+` `-` `~` | |
| 10 | `**` | `-2 ** 2` is `-4`, but `2 ** -2` is `0.25` |

The walrus sits low too, below `or`: `x := a or b` binds the whole `or`.

**Assignment is the loosest operator**, so `a = b = 0` evaluates the
rightmost expression once and hands the same object to both names:

```python
a = b = 0
print(a is b)               # Output: True
c = d = [1]
d.append(2)
print(c)                    # Output: [1, 2] — one list, two names (chapter 02)
```

For immutables the shared object never matters — nobody can edit the `0`.
For a list it does: `c` and `d` label one list, so `d.append(2)` shows
through `c`.

**Augmented assignment on lists is the same story in one operator:**
`a += [3]` mutates through every alias, `a = a + [3]` builds a new list and
moves only `a` — chapter 02 ran the trap, §3.5 explained the methods.
**Mixed lines need parentheses, not memory:** `1 << 2 + 3` is `32`, not `7`,
because `+` binds tighter than `<<`.

Python also accepts any expression as a statement, which is legal and
almost a smell:
```python
x = 1
x + 1        # runs, value discarded — a line that does nothing
x < 2        # runs too — nearly always a comparison that lost its `if`
print(x)     # Output: 1
```

Java would reject both; a typo like `price > max_price;` compiles into
silence. If a line's job is producing a value, something should consume it
— an assignment, a `return`, a `print`, an `if`.

## 3.7 Bitwise operators, briefly

`&`, `|`, `^`, `~`, `<<`, `>>` operate on the binary digits of an `int`.
Python's `int` is arbitrary precision (chapter 02), so they span as many
bits as the number needs, and `~x` is always `-x - 1`:

```python
print(12 & 10)              # Output: 8    — bits set in both
print(12 | 10)              # Output: 14   — bits set in either
print(12 ^ 10)              # Output: 6    — bits set in exactly one
print(~5)                   # Output: -6   — always -x - 1
print(1 << 8)               # Output: 256  — shift left: a power of two
print(-8 >> 1)              # Output: -4   — arithmetic shift FLOORS, like //
```

Where they show up in ordinary code:

**Flags and permission masks** — one bit per option:

```python
READ, WRITE, EXEC = 4, 2, 1
perms = READ | WRITE
perms |= EXEC
print(perms)                        # Output: 7
print(bool(perms & WRITE))          # Output: True — granted?
print(perms & 8)                    # Output: 0 — not in the mask at all
```

**Set intersection** — the same symbols on `set` mean set algebra, which is
where you will use them most:

```python
print({1, 2, 3} & {2, 3, 4})        # Output: {2, 3} — intersection
```

(`|` unions, `-` difference, `^` symmetric difference — chapter 10.)

**Bytes on integers** — packing a number into two bytes and back, which
chapter 13 does for real:

```python
print((258).to_bytes(2, "big"))           # Output: b'\x01\x02'
print(int.from_bytes(b"\x01\x02", "big")) # Output: 258
```

The precedence trap: unary `~` binds tighter than `&`, so parentheses
decide:

```python
x, mask = 0b0011, 0b1111
print(~x & mask)                 # Output: 12  — (~x) & mask
print(~(x & mask))               # Output: -4  — a different question
```

Same two operators, two answers, and nothing in the values says which was
meant — parenthesize mixed unary/binary bitwise expressions, as in §3.6.
## Where this shows up in real projects

1. **Range guards** — `if 0 <= idx < len(items):` before indexing,
   `start <= i < end` at the top of a loop, `0 <= pct <= 100` in validation.
2. **Defaults with `or`** — `host = config.get("host") or "localhost"`:
   right for strings, a bug when the value can legitimately be `0`.
3. **Guards that skip work** — `data and data.get("price")`,
   `path and os.path.exists(path)`: the right side depends on the left
   being non-empty.
4. **Accumulators** — `total += price`, `count //= 1000` for bucketing,
   `n **= 2`, `seen |= {key}`: left side evaluated once.
5. **Membership** — `if suffix in ALLOWED`, `if key not in cache`: O(1) on
   dicts and sets, clearer than a chain of `==`.
6. **Flags, masks, set algebra** — `perms |= READ`, `flags & DEBUG`,
   `& 0xFF` on a protocol header, `new_ids & existing_ids` for overlap.
7. **Float comparisons in tests** — `math.isclose` in assertions: a raw
   `==` passes locally and fails in CI.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `-7 // 2` is `-4` where you expected `-3` | `//` floors toward −∞; C and Java truncate toward zero | `int(a / b)` — but `//` is what stays consistent with `%` |
| `x = a or 30` loses a legitimate `0` | `or` returns the first *truthy* operand, and `0`, `0.0`, `""` are falsy (chapter 02) | `x = 30 if x is None else x` |
| `1 < "a"` raises `TypeError` | Python 3 refuses to order `int` against `str`; Python 2 ordered by type | Convert on purpose first, or reject the mixed data |
| `-2 ** 2` is `-4` | `**` binds tighter than unary minus | `(-2) ** 2` — parenthesize any negative base |
| `0.1 + 0.2 == 0.3` is `False` | binary float representation (chapter 02) | `math.isclose(a, b)`, or `abs(a - b) < 1e-9` |
| `a += [3]` changes the "other" list | `+=` calls `__iadd__` and mutates the shared object; `a = a + [3]` rebinds only `a` | Copy first — `b = list(a)` — if the alias should stay isolated |
| A comprehension variable is still defined afterwards | `:=` binds in the containing scope, not inside the comprehension | Use a fresh name, or restructure so nothing leaks |
| `not a and b` does not mean `not (a and b)` | `not` binds tighter than `and`, looser than comparisons | Parenthesize the group you meant |
## Practice

Work these in one scratch file, breaking each on purpose before fixing it.

1. **Sign lab.** Print `7 / 2`, `-7 / 2`, `7 // 2`, `-7 // 2`, `-7 % 2`,
   `7 % -2`, the identity with `a, b = -7, 2`, `divmod(-7, 2)`.
   **Observe:** `/` keeps the fraction, `//` floors to `-4`, the remainder
   is `1`, the identity is `True`.
2. **Chain lab.** Print `1 < x < 10` for `x` of `5`, `0`, `10`; run the
   `f()` counter; with `a, b = 0, 5` evaluate `not a == b`, `not a or b`,
   `not (a or b)`, `not a and b`.
   **Observe:** the chain excludes both endpoints, `f()` runs once where
   the `and` spelling runs it twice, and `not a or b` differs from
   `not (a or b)`.
3. **Membership and mixed types.** `"ell" in "hello"`, `2 in [1, 2, 3]`,
   `"a" in {"a": 1}`, `4 not in [1, 2, 3]`, then `print(1 < "a")`.
   **Observe:** dict `in` tests keys; `1 < "a"` raises
   `TypeError: '<' not supported between instances of 'int' and 'str'`.

4. **Truthiness defaults.** With `name = ""` run `name or "anonymous"`;
   with `retries = 0` run `retries = retries or 3` and the `is None` fix;
   then `True or 1 / 0`, `False and 1 / 0`.
   **Observe:** the empty string gets its default while the legitimate `0`
   becomes `3`; neither line raises — the right side never evaluates.5. **Ternary and walrus.** `"item" if n == 1 else "items"` for `n` of `1`
   and `7`; `"yes" if True else 1 / 0`; the `while (line := ...)` loop;
   `(y := abs(v)) > 2` then `print(y)`; a bare `y := 1`.
   **Observe:** the dead branch never evaluates; the loop stops at `None`;
   `y` survives holding `5`; the bare walrus is a `SyntaxError`.
6. **Overload something.** Type the `Vector` class from §3.5, run
   `Vector(1, 2) + 1`, then compare `x = 2; y = x; x += 1` with
   `a = [1, 2]; b = a; a += [3]`.
   **Observe:** `+` reports `unsupported operand type(s) for +: 'Vector' and
   'int'`; the int `+=` leaves `y` at `2`, the list `+=` changes `b`.
7. **Bit box.** `12 & 10`, `12 | 10`, `12 ^ 10`, `~5`, `1 << 8`, `-8 >> 1`,
   `{1, 2, 3} & {2, 3, 4}`, the flag block, `~x & mask` vs `~(x & mask)`.
   **Observe:** `~5` is `-6`, `>>` floors like `//`, the set `&` is
   intersection, the mask lines give `12` and `-4`.
That loop — edit, run, read the error — is chapter 02's feedback cycle.

## Questions

1. What do `/`, `//` and `%` evaluate to for `-7` and `2`, why do `//` and
   `%` agree, and what does their identity buy over Java's
   `((x % n) + n) % n`?
2. Expand `1 < x < 10`: what does it evaluate to, how often does the middle
   operand run, and what does the same line do in C?
3. Give the results of `0 and 8`, `7 and 8`, `"" or "world"` and
   `type("a" or "b")`, then explain why `retries = retries or 3` is a bug
   when `retries` can be `0`. What test replaces it?
4. What is the evaluation order of `x if cond else y`? What is `:=` for,
   and in which scope does it bind inside a comprehension?
5. Why is every operator a method call? Walk `Vector(1, 2) + 1` to the
   `TypeError`, explain `NotImplemented`, and name the two dunders that
   decide whether `x += y` mutates or rebinds.
6. Give the precedence order of `not`, `and` and `or`, two lines whose
   meaning changes because of it, and the difference between `a = b = 0` and
   `c = d = [1]`.
7. What do `&`, `|`, `~` and `<<` do, name three places they show up, and
   why does `~x & mask` differ from `~(x & mask)`?

## Answers

1. **For `a = -7, b = 2`:** `a / b` is `-3.5`, `a // b` is `-4` (floor
   toward −∞), `a % b` is `1` (sign of the divisor). One rounding gives
   all three, so `a == (a // b) * b + a % b` holds for every pair —
   wrap-around math with no sign repair, where Java needs
   `((x % n) + n) % n`.

2. **`1 < x < 10` is `(1 < x) and (x < 10)`.** Python evaluates the left
   comparison and, only if true, `x < 10` — with `x` fetched once, which
   the counter showed: `1`, not `2`. In C it parses as `(1 < x) < 10`, and
   since `0 < 10` and `1 < 10` it is always true.

3. **`0 and 8` is `0`** (left falsy, right untouched), **`7 and 8` is `8`**
   (right operand), **`"" or "world"` is `"world"`** (`or` falls through),
   **`type("a" or "b")` is `<class 'str'>`** — an operand, not a bool.
   `retries = retries or 3` asks "is it truthy?", so a legitimate `0`
   becomes `3`. Test for absence instead:
   `retries = 3 if retries is None else retries`.

4. **The condition evaluates first, then exactly one branch; the other
   never runs** — `"yes" if True else 1 / 0` prints `yes` and cannot raise.
   **The walrus evaluates the right side, binds it to a name, and evaluates
   to that value**, so a condition tests and names in one pass. **Inside a
   comprehension `:=` binds in the containing scope**, so `y` survives with
   its last value: an intermediate out of the loop, or a leak.

5. **Operators are sugar for dunder methods:** `+` calls `__add__`.
   `Vector(1, 2) + 1` enters `Vector.__add__`, sees an `int`, returns
   `NotImplemented` — "my type doesn't handle this", not an error — and
   Python raises the `TypeError` above because nothing else volunteered.
   `+=` tries `__iadd__` first (mutating), then falls back to `__add__`
   plus rebinding: `int` has no `__iadd__`, so `x += 1` moves the label;
   `list.__iadd__` mutates the shared list.

6. **`not` binds tightest, then `and`, then `or`:** `not a and b` parses
   as `(not a) and b`, `not a or b` as `(not a) or b`. With `a, b = 0, 5`
   those give `5` and `True`, where the parenthesized forms give `True`
   and `False`. **Chained assignment runs right to left and shares one
   object:** `a = b = 0` gives both names the same `0`; `c = d = [1]` gives
   both names one list, so `d.append(2)` shows in `c`.
7. **`&` keeps bits in both, `|` in either, `^` exactly one, `~` flips
   every bit (`~x` is `-x - 1`), `<<`/`>>` shift** — `>>` flooring on
   negatives, like `//`. They show up as permission flags, set algebra, and
   byte packing (`(258).to_bytes(2, "big")`). **`~x & mask` differs from
   `~(x & mask)`** because `~` binds tighter: the first inverts then masks
   (`12`), the second masks then inverts (`-4`).

## What you know now

- `/` is true division, `//` floors toward −∞ while C truncates, `%`
  follows the divisor — one rounding pinned by
  `a == (a // b) * b + a % b`, so positive divisors give positive modulo
  free.
- `**` beats unary minus (`-2 ** 2` is `-4`), integers never overflow, and
  augmented forms evaluate the left side once.
- Chains: `1 < x < 10` is `(1 < x) and (x < 10)` with the middle evaluated
  once; `in`/`not in` are comparisons; mixed types raise `TypeError`;
  computed floats need `math.isclose`.
- `and`/`or` return operands and short-circuit; `not` always returns a
  bool; `a or b` as a default only when every falsy value should be
  replaced.
- The conditional expression tests the condition then runs one branch;
  `:=` binds and tests in one step, leaks into the containing scope from a
  comprehension, and needs parens as a statement.
- Operators are dunders: `__add__`, `__mul__`, `__eq__` and `__repr__` make
  `+` work, `NotImplemented` yields the honest `TypeError`, `__iadd__` vs
  `__add__` decides mutate-or-rebind.
- Precedence to carry: `not` before `and` before `or`, `+` before `*`,
  `**` above unary minus — and parenthesize mixed expressions instead of
  trusting memory.
- Bitwise covers flags, masks, set intersection and byte packing;
  `~x & mask` is not `~(x & mask)`.
Next: Control flow — chapter 04: `if`/`elif`, `for` over anything, `while`
with its `else`, and structural pattern matching — where the nested ternary
from §3.4 stops being an expression.
