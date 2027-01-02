---
layout: default
title: Functions and lambdas
parent: Python
nav_order: 11
---

# Functions and lambdas

A function is an object that runs later: it carries its code, its parameter
list, and a namespace of its own, and — because it is an ordinary object —
it can be stored, passed around and returned like anything else. This
chapter covers how parameters bind (including the default-argument rule
that surprises everyone once), how `*args` and `**kwargs` collect and
forward arguments, what a closure actually keeps alive, what first-class
functions make possible in practice, and where `lambda` belongs — which
is a smaller place than most people give it. Keep `scratch.py` open;
every output is in the comments.

## 11.1 Functions are objects

`def` is an assignment statement: it runs the function body *once* (to
create the object) and binds the name to it. Nothing about the name is
special:

```python
def shout(text):
    return text.upper()

ref = shout                     # another name for the same object
print(ref("hi"))                # Output: HI
print(ref is shout, callable(shout))   # Output: True True
print(shout.__name__)           # Output: shout
```

Because functions are objects, they go wherever objects go: into lists
and dicts, into arguments, out as return values:

```python
def add(a, b): return a + b
def sub(a, b): return a - b

table = {"+": add, "-": sub}
print(table["+"](7, 2))                     # Output: 9
print(sorted(["bb", "a", "ccc"], key=len))  # Output: ['a', 'bb', 'ccc']
```

`key=len` passes the built-in function itself — not a call to it. That is
the entire claim of "first-class functions": a function can be data. It
is why `sorted` can take a custom ordering, why callbacks exist, why a
web framework can call a function you registered by name, and why
decorators (chapter 15) are possible at all. `table["+"](7, 2)` does not
care who wrote `add` or what the function is called; it only cares that
the object accepts two arguments and returns something.

Two small consequences worth settling now. First, a function is created
where the `def` line executes, so it exists only after that line — a
`def` inside an `if` binds the name conditionally, and calling it when
the branch did not run is a `NameError`, not a syntax problem. Second,
every call to the same function object runs the same code with a fresh
namespace; two *different* function objects created by the same `def` in
a loop are still separate objects with separate state (§11.4).

## 11.2 Parameters: positional, keyword, defaults

Arguments bind in three steps: positional arguments fill parameters left
to right, `name=value` keywords fill named parameters in any order, and
everything left over is an error the interpreter reports with the exact
signature it expected:

```python
def clamp(value, /, low=0, *, high=100):
    return max(low, min(value, high))

print(clamp(150), clamp(5, 10), clamp(5, low=10))   # Output: 100 10 10
try:
    clamp(value=50)
except TypeError as e:
    print("TypeError:", e)

# Output: TypeError: clamp() got some positional-only arguments passed
#         as keyword arguments: 'value'
```

`/` marks everything before it **positional-only**; `*` marks everything
after it **keyword-only**. Neither is decoration: positional-only exists
so callers cannot rename parameters you do not want named (the standard
library uses it for `int(x, base=...)`-style signatures), keyword-only
exists so a required option can never be mistaken for a positional one —
`high=100` above has a default, but a keyword-only parameter may just as
well be required, and it can never collide with `value`. Defaults
themselves bind **once**, when the `def` executes:

```python
def append_to(item, bucket=[]):
    bucket.append(item)
    return bucket

print(append_to(1))            # Output: [1]
print(append_to(2))            # Output: [1, 2] — one list, shared by every call
```

The list literal is evaluated a single time and lives attached to the
function object; calls that omit `bucket` all receive that same list.
This is the mutable-default-argument trap from
[chapter 02](02-types-and-variables.md), and it is the reason the fix is
always the same shape:

```python
def append_to(item, bucket=None):
    if bucket is None:
        bucket = []
    bucket.append(item)
    return bucket

print(append_to(1), append_to(2))   # Output: [1] [2]
```

`None` is a sentinel meaning "no argument was given", and a fresh list
is created per call inside the function where it belongs. The rule
splits on mutability: immutable defaults (`n=10`, `sep=" "`, `()`) are
completely safe because nothing can change them; mutable defaults are
only safe when you *want* one shared object — which is almost never.

One structural rule closes the topic: a required parameter cannot follow
an optional one, `def f(a=1, b)` is a `SyntaxError` at definition time,
and that is why keyword-only parameters exist at all.

## 11.3 `*args` and `**kwargs`

Two star-parameters collect whatever is left after normal binding — a
tuple of extra positionals and a dict of extra keywords:

```python
def log(level, *args, **kwargs):
    print(level, "|", args, "|", kwargs)

log("INFO", "started", "retrying", retries=3)
# Output: INFO | ('started', 'retrying') | {'retries': 3}
```

`level` took the first positional argument; `*args` swallowed the rest
as a tuple; `**kwargs` took the keywords as a dict. The same stars work
in the other direction, at the *call* site, where they unpack:

```python
def area(w, h): return w * h

print(area(*[3, 4]), area(**{"w": 3, "h": 4}))   # Output: 12 12
try:
    area(**{"width": 3, "height": 4})
except TypeError as e:
    print("TypeError:", e)

# Output: TypeError: area() got an unexpected keyword argument 'width'
```

`*` expands an iterable into positional arguments; `**` expands a
mapping into keyword arguments, which means the keys must be strings and
must match real parameter names — the `TypeError` above is the
signature check doing its job. Inside the function, unpacking the tuple
is one line (`first, *rest = args`), and at the call site the two stars
are how you forward everything to another function without knowing the
signature:

```python
def area(w, h): return w * h

def traced(fn, *args, **kwargs):
    print("calling", fn.__name__, "with", args, kwargs)
    return fn(*args, **kwargs)

print(traced(area, 3, 4))
# Output: calling area with (3, 4) {}
#         12
```

That wrapper accepts any call and passes it on unchanged — the skeleton
of every decorator you will write in chapter 15, and of logging, timing
and retry wrappers in every codebase. For dicts, `{**a, **b}` merges two
mappings (right side wins), which since 3.9 has the operator spelling
`a | b` covered in chapter 10.

Two habits keep `**kwargs` honest. Use it to *collect* (variadic
functions, wrappers) or to *forward*, and if you forward it, do not
silently drop keys: an unexpected keyword should become a `TypeError`
or an explicit error, not vanish. And remember that after `**kwargs` is
consumed, `kwargs` is an ordinary dict — iterate it, check it with `in`,
merge it like any other.

## 11.4 Closures and `nonlocal`

A nested function that mentions a variable from the enclosing scope
keeps that variable alive: the function object stores a reference to the
enclosing namespace, not a snapshot of it. That combination — code plus
its environment — is a **closure**:

```python
def make_counter(start=0):
    n = start
    def count():
        nonlocal n
        n += 1
        return n
    return count

c1 = make_counter()
c2 = make_counter(10)
print(c1(), c1(), c2())                 # Output: 1 2 11
print(c1.__closure__[0].cell_contents)  # Output: 2
```

Each call to `make_counter` builds a fresh namespace with its own `n`,
returns the inner function, and that function keeps the namespace — and
therefore `n` — reachable for as long as `count` exists. Two counters
do not interfere because they captured two different environments; you
can even inspect the captured value through `__closure__`, which is a
tuple of cells holding the free variables.

`nonlocal` is required because assignment inside a nested function
otherwise makes the name local to *that* function. Delete the line and
the very first `n += 1` fails:

```python
def broken():
    n = 0
    def inc():
        n += 1          # UnboundLocalError: n is local to inc now
        return n
    return inc

try:
    broken()()
except UnboundLocalError as e:
    print(type(e).__name__ + ":", e)

# Output: UnboundLocalError: cannot access local variable 'n' where it
#         is not associated with a value
```

`nonlocal` says: this name belongs to the enclosing function, mutate
that one. (Module-level names need no keyword — assignment at module
scope is already global — and chapter 15 uses this same machinery for
decorators.)

The trap that bites everyone is **late binding**: a closure captures the
*variable*, and the variable is read when the function runs, not when it
is created:

```python
fns = [lambda: i for i in range(3)]
print([f() for f in fns])                 # Output: [2, 2, 2]

fns = [(lambda i=i: i) for i in range(3)]
print([f() for f in fns])                 # Output: [0, 1, 2]
```

All three lambdas closed over the same `i`, which is `2` by the time any
of them runs — the loop variable is one variable, reused every pass (the
same story chapter 04 tells about `for`). The default-argument form
binds the *value* at creation time, giving each lambda its own copy.
`functools.partial` and a small `def` factory do the same job when the
expression stops being one line.

## 11.5 First-class functions in practice

Four patterns cover most real uses. They are all the same idea —
behavior passed as data — but each has a shape you will recognize.

**A key or predicate.** `sorted`, `min`, `max` and `groupby` all accept
a callable that computes the thing to compare (§11.1's `key=len`),
and `any`/`all`/`filter` accept one that answers yes or no:

```python
words = ["pear", "fig", "banana"]
print(sorted(words, key=len))                              # Output: ['fig', 'pear', 'banana']
print(max(words, key=len))                                 # Output: 'banana'
print(any(w.startswith("b") for w in words))               # Output: True
```

**A dispatch table** replaces an `if`/`elif` ladder when the branches
are all "look up a name, call it":

```python
def handle_add(a, b): return a + b
def handle_sub(a, b): return a - b

HANDLERS = {"add": handle_add, "sub": handle_sub}

def dispatch(op, a, b):
    try:
        fn = HANDLERS[op]
    except KeyError:
        raise ValueError(f"unknown op {op!r}") from None
    return fn(a, b)

print(dispatch("add", 2, 3), dispatch("sub", 9, 4))   # Output: 5 5
try:
    dispatch("mul", 2, 3)
except ValueError as e:
    print(e)

# Output: unknown op 'mul'
```

Adding a command is adding a dict entry, and the error message comes
from one place instead of a chain of `elif`s. This is how command
routers, webhook handlers and plugin registries are built.

**A factory** — a function that returns a function with settings baked
in:

```python
def repeat(word, times=2):
    def show():
        return word * times
    return show

ha = repeat("ha", 3)
print(ha())                    # Output: hahaha
```

`repeat` returned a closure: `show` captured `word` and `times` from the
call that made it. The same job with fewer moving parts is
`functools.partial`, which pre-fills leading arguments:

```python
from functools import partial

base16 = partial(int, base=16)
print(base16("ff"), base16("10"))    # Output: 255 16
```

**A callback** is any of the above used by someone else's code — a
`key=`, an `on_complete=`, a validation hook. The caller does not know
what your function does; it only knows when to call it. And note what
`map`/`filter` are: built-in callback runners. Comprehensions usually
read better for the simple cases (`[w.upper() for w in words if w]`), and
`map`/`filter` earn their place when the function already exists as a
name or when several iterables are involved.

Every one of these patterns is a function taking a function and
returning something new — which is exactly what chapter 15's decorators
formalize, and exactly what `@contextmanager` in chapter 09 already did
for you with a generator.

## 11.6 `lambda`: where it belongs

A `lambda` is an anonymous function whose body is a **single
expression**. It has no statements: no assignments, no `for` loops, no
`print` *statements* (a call like `print(x)` is an expression, so it is
legal — and usually a sign you wanted a `def`). It is created at the
point of use and thrown away after:

```python
pairs = [(1, "beta"), (2, "alpha")]
print(sorted(pairs, key=lambda p: p[1]))          # Output: [(2, 'alpha'), (1, 'beta')]
print(list(filter(lambda n: n % 2, range(6))))    # Output: [1, 3, 5]
```

Where it belongs: one-line `key=` functions, inline predicates for
`any`/`filter`, and short callbacks wired up at the call site. The test
is simple — if the function needs a name you would ever type, a comment
to explain it, or more than one expression, it is a `def`:

```python
import sys, traceback

def run(fn):
    try:
        fn(1)
    except ZeroDivisionError:
        frames = traceback.extract_tb(sys.exc_info()[2])
        print("failed in", frames[-1].name)

run(lambda x: x / 0)
# Output: failed in <lambda>
```

That `<lambda>` is the cost: tracebacks, `help()` and profiler output
all show it instead of a real name. The same applies to the habit of
assigning a `lambda` to a name — `double = lambda x: x * 2` does
everything `def double(x): return x * 2` does, except it names the
function `<lambda>` in every traceback and `__name__` reads `<lambda>`
instead of `double`. The `def` is never longer and is always clearer.

A `lambda` also cannot contain statements, which you will discover the
moment you try to give it two lines:

```python
try:
    eval("lambda x: y = x + 1")
except SyntaxError as e:
    print(e.msg)
# Output: invalid syntax
```

(The exact wording varies by version; the point is that assignments live in
function bodies, and a `lambda` body is an expression. Write `def`.)
Where a `lambda` is *tempting but wrong* is state: it cannot contain a
loop that accumulates, so "quick one-liners" that need three statements
become nested-lambda puzzles nobody can read. Reach for `def` the moment
the expression stops being obvious.

## 11.7 What Python sees: names, defaults, signatures

Everything this chapter described is visible on the function object,
and frameworks read it constantly:

```python
import inspect

def f(a, b=2, *args, flag=True, **kwargs):
    """Do the thing."""
    return a

print(f.__name__, "|", f.__doc__, "|", f.__defaults__, "|", f.__kwdefaults__)
print(str(inspect.signature(f)))
print(list(inspect.signature(f).parameters))

# Output: f | Do the thing. | (2,) | {'flag': True}
#         (a, b=2, *args, flag=True, **kwargs)
#         ['a', 'b', 'args', 'flag', 'kwargs']
```

`__defaults__` holds only the *positional* defaults as a tuple, in
parameter order; keyword-only defaults live in `__kwdefaults__`. The
signature — the same data the interpreter uses to produce those
`TypeError`s in §11.2 — is available as objects through
`inspect.signature`, which is how a CLI framework turns your function's
parameters into command-line flags, how a web framework validates a
request body, and how a dependency injector decides what to pass in.

`__name__` and `__doc__` matter for the same reason: a plugin registry
keys handlers by `fn.__name__`, `help()` prints `__doc__`, and a
decorator that wraps a function without copying these attributes turns
every registered name into `wrapper` — the reason `functools.wraps`
exists, which chapter 15 takes apart. Annotations (`f.__annotations__`)
are the one piece here that says nothing at runtime beyond a dict of
strings; chapter 16 covers what a type checker does with them.

## Where this shows up in real projects

1. **Callbacks and hooks** — `on_success=`, `key=`, `sorted(...)`,
   `threading.Thread(target=...)`, `atexit.register(...)`: every API
   that runs your code later takes a function object and calls it with
   arguments it chooses.
2. **Command and type dispatch** — CLI subcommands, webhook event
   types, `{"png": decode_png, "jpg": decode_jpeg}`: the dict lookup
   replaces the `if`/`elif` ladder and makes adding a case a one-line
   change.
3. **Factories and configuration** — clients built with a base URL and
   timeout pre-filled (`partial` or a closure), per-user or per-tenant
   callables, test fixtures that produce a fresh helper each time.
4. **Framework plumbing** — decorators registering views, dataclasses
   reading `__annotations__`, `inspect.signature` building parameter
   lists: libraries spend as much time handling functions as you spend
   writing them.
5. **Small scripts** — `key=` on a `sort`, `any(...)` over a
   comprehension, one `lambda` in a `filter`: the first-class-function
   habit is what keeps a 50-line script from becoming 150.

## Common mistakes

- **Mutable default argument.** `def f(x, bucket=[])` shares one list
  across every call, so state leaks between calls. Fix: `bucket=None`
  and create the list inside (§11.2).
- **Late-bound loop variables.** `[lambda: i for i in range(3)]`
  returns three calls to the final value. Fix: a default argument
  (`lambda i=i: i`), `functools.partial`, or a `def` factory.
- **`nonlocal` forgotten.** Assignment to an enclosing variable in a
  nested function raises `UnboundLocalError`. Fix: `nonlocal n` (or
  mutate a captured object instead of rebinding the name).
- **`key=len()` instead of `key=len`.** Passing the *result* of a call
  evaluates it once, immediately, and `sorted` gets an `int` —
  `TypeError: 'int' object is not callable`. Fix: pass the function:
  `key=len`.
- **`lambda` given a name.** `f = lambda x: ...` names the object
  `<lambda>` in tracebacks, `help()` and profilers. Fix: `def f(x):`
  — same length, real name.
- **`lambda` that should be a `def`.** Multi-expression bodies,
  statements, or logic needing a comment do not fit one expression.
  Fix: a `def`, possibly nested; readability beats brevity here.
- **`**kwargs` silently swallowed.** A wrapper that accepts `**kwargs`
  and never forwards or checks them hides typos in keyword names.
  Fix: forward with `**kwargs`, validate explicitly, or let the
  unexpected keyword raise.
- **Confusing `*args` with a list parameter.** `f(1, [2, 3])` with
  `def f(*args)` gives `args = (1, [2, 3])` — two arguments, the second
  a list. Fix: `def f(first, *rest)` when the first argument has a name.
- **Positional-only calls by keyword.** After `/`, `clamp(value=5)`
  raises `TypeError` by design (§11.2). Fix: read the signature —
  `/` and `*` are contracts, not noise.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **The mutable default.** Run §11.2's `append_to` trap, then fix it
   with the `None` sentinel, then try a third call with an explicit
   list argument `append_to(3, ["x"])`.
   **Observe:** `[1]` then `[1, 2]` from the trap (state leaking across
   calls), `[1]` then `[2]` from the fix (fresh list per call), and the
   explicit argument working in both versions — the parameter is only
   shared when you let the default supply it.
2. **Positional-only and keyword-only.** Run §11.2's `clamp`, call it
   all four ways, then delete the `/` and repeat `clamp(value=50)`.
   **Observe:** `100 10 10` then `TypeError: ... positional-only
   arguments passed as keyword arguments: 'value'` — and with `/`
   removed, the same call silently succeeds, which shows the marker is
   the only thing enforcing the contract.
3. **Collect and forward.** Run §11.3's `log` and `traced`, then pass
   `traced(area, *[3, 4], **{"h": 4})` and an unknown keyword to
   `area`.
   **Observe:** `INFO | ('started', 'retrying') | {'retries': 3}` from
   collection, `calling area with (3, 4) {}` from forwarding, and
   `TypeError: area() got an unexpected keyword argument` when a
   forwarded key matches no parameter — the signature check firing
   through the wrapper.
4. **Break a closure.** Run §11.4's `make_counter`, delete the
   `nonlocal` line, then run the late-binding list and fix it with a
   default argument.
   **Observe:** `1 2 11` and cell contents `2` while `nonlocal` is
   present; `UnboundLocalError: cannot access local variable 'n' ...`
   without it; and `[2, 2, 2]` becoming `[0, 1, 2]` once the value is
   bound at creation instead of read at call time.
5. **Dispatch versus `elif`.** Run §11.5's `dispatch`, then implement
   the same three operations as an `if`/`elif` chain and add a fourth
   operation to each version.
   **Observe:** `5 5` from both, but the dict version needs one entry
   and one handler function while the chain needs a new branch — and
   the unknown-op error lives in exactly one place in the dict version.
6. **Lambda hygiene.** Run §11.6's `sorted`/`filter`, then print
   `__name__` for a `lambda` and for a `def` doing the same job, and
   raise inside both through `run`.
   **Observe:** identical results from `lambda p: p[1]` and a `def`,
   `<lambda>` versus the real name in `__name__`, and `failed in
   <lambda>` in the traceback frame — the naming cost of anonymity.
7. **Read the signature.** Run §11.7's `inspect` block, then add a
   decorator without `functools.wraps` around `f` and print
   `f.__name__` and `str(inspect.signature(f))` again.
   **Observe:** `f | Do the thing. | (2,) | {'flag': True}` and the
   full parameter list from the undecorated function — then `wrapper`
   and the wrapper's signature (`(*args, **kwargs)`) after decorating,
   which is the bug `functools.wraps` exists to prevent.

That loop — define, call, read the `TypeError`, adjust the signature —
is chapter 01's feedback cycle pointed at functions: the interpreter
knows the contract you wrote, and it will tell you the moment your call
disagrees with it.

## Questions

1. Explain why `def` is an assignment and what it means that functions
   are objects. Give two pieces of evidence from §11.1 — one showing a
   function stored as data, one showing a function passed as data — and
   say what "first-class" buys you.
2. State the three rules of argument binding in §11.2 (positional,
   keyword, defaults) and when a default is evaluated. Reproduce the
   mutable-default output and explain mechanically why `append_to(2)`
   printed `[1, 2]`. What is the fix, and which defaults are safe
   without it?
3. What do `/` and `*` mean in a signature? Quote the two `TypeError`
   messages from §11.2 and §11.3 and say which boundary each one
   enforces. Why would a library make `value` positional-only?
4. In §11.3, what types do `*args` and `**kwargs` collect, and what do
   `*` and `**` do at a call site? Show the forwarding wrapper and
   explain what should happen when a forwarded keyword matches no
   parameter — and what goes wrong if a wrapper drops it silently.
5. Define a closure. In §11.4, why do `c1` and `c2` count
   independently, what does `nonlocal` change, and what error do you
   get without it? Then explain the `[2, 2, 2]` output and both fixes.
6. Give four first-class-function patterns from §11.5 with one line
   each, and say how a dispatch table improves on an `if`/`elif`
   ladder. What do `map`/`filter` do, and when is a comprehension the
   better spelling?
7. What is a `lambda`, what can its body contain, and what does it cost
   in a traceback? State the rule for choosing between `lambda` and
   `def`, and explain why `double = lambda x: x * 2` is a habit to
   drop.
8. Which attributes in §11.7 hold positional defaults and keyword-only
   defaults, and what does `inspect.signature` return? Name three
   pieces of framework behavior that read this data, and explain what a
   decorator without `functools.wraps` does to it.

## Answers

1. `def` runs the function's body once to build a function object and
   binds the name to it — the same operation `x = 5` performs for an
   int. Evidence: `table = {"+": add, "-": sub}` stores functions as
   dict values, and `sorted(..., key=len)` passes one as an argument
   (with `ref = shout` showing two names, one object). First-class
   means functions can be stored, passed and returned like any value —
   which is what makes callbacks, custom sort keys, dispatch tables,
   factories and decorators possible.

2. Positional arguments fill parameters left to right; `name=value`
   keywords fill named parameters in any order; defaults are evaluated
   **once, at `def` time**, and stored on the function object. The
   literal `[]` is created when the `def` runs, so `append_to(1)` and
   `append_to(2)` receive the same list object and the second call
   prints `[1, 2]` — state from call one still in it. The fix is
   `bucket=None` plus `bucket = []` inside the body, creating a fresh
   list per call. Immutable defaults (`10`, `" "`, `()`) need no fix
   because they cannot change.

3. `/` makes preceding parameters positional-only — callers may not
   name them — and `*` makes following parameters keyword-only. The
   §11.2 message `clamp() got some positional-only arguments passed as
   keyword arguments: 'value'` enforces the left boundary; the §11.3
   message `area() got an unexpected keyword argument 'width'` comes
   from the `**` unpacking keys that match no parameter. A library
   makes a parameter positional-only to keep its call spelling stable
   (renaming it later cannot break callers who pass by keyword) and to
   allow overloads like `int(x)` versus `int(x, base)`.

4. `*args` collects extra positionals into a **tuple**, `**kwargs`
   collects extra keywords into a **dict**. At a call site, `*`
   expands an iterable into positional arguments (`area(*[3, 4])`) and
   `**` expands a mapping into keyword arguments (`area(**{"w": 3,
   "h": 4})`), whose keys must be real parameter names. The forwarding
   wrapper (`traced(fn, *args, **kwargs)` then `fn(*args, **kwargs)`)
   passes everything through unchanged; a forwarded keyword matching
   no parameter should raise `TypeError` (that check is the contract),
   so a wrapper that swallows `**kwargs` silently turns a typo into
   missing data.

5. A closure is a function together with references to the enclosing
   scope it captured — code plus environment. `c1` and `c2` are two
   calls to `make_counter`, so each captured its own namespace with its
   own `n` (visible as `c1.__closure__[0].cell_contents`), which is why
   one counts from 0 and the other from 10. `nonlocal n` tells `count`
   that `n += 1` targets the enclosing variable; without it the
   assignment makes `n` local to `count` and the first call raises
   `UnboundLocalError: cannot access local variable 'n' where it is
   not associated with a value`. The lambdas print `[2, 2, 2]` because
   they all read the single loop variable `i` at call time, when the
   loop has finished; binding the value at creation — default argument
   `lambda i=i: i` or `partial` — gives `[0, 1, 2]`.

6. Four patterns: a **key/predicate** (`key=len`, `any(...)`), a
   **dispatch table** (`HANDLERS[op]` instead of `elif` chains),
   a **factory** returning a configured function (`repeat("ha", 3)`,
   `functools.partial`), and a **callback** handed to someone else's
   code (`on_complete=`, `Thread(target=...)`). The table wins because
   adding a case is adding an entry, the error path exists once, and
   the mapping is data you can inspect or extend — instead of a chain
   you must edit in the middle. `map`/`filter` apply a function to
   every element or keep passing ones; for simple transforms a
   comprehension reads better, while `map`/`filter` fit when the
   function already has a name or several iterables zip together.

7. A `lambda` is an anonymous function whose body is a single
   expression — no assignments, no loops, no statements; anything with
   more than one expression (or anything that deserves a name) becomes
   a `def`, because tracebacks, `help()` and profilers report
   `<lambda>` instead of a real name. `double = lambda x: x * 2` is a
   habit to drop: the `def` form is the same length, binds the name
   `double`, and gives `double.__name__ == "double"` — while the
   assignment version leaves every traceback frame saying `<lambda>`.

8. `__defaults__` holds the positional defaults as a tuple (`(2,)`),
   `__kwdefaults__` holds keyword-only defaults (`{'flag': True}`), and
   `inspect.signature(f)` returns a `Signature` object that stringifies
   to `(a, b=2, *args, flag=True, **kwargs)` with ordered
   `parameters`. Frameworks read it to build CLI flags from parameters,
   validate request data against accepted keywords, and inject
   dependencies — and `__name__`/`__doc__` feed plugin registries and
   `help()`. A decorator without `functools.wraps` leaves the wrapper's
   `__name__` (`wrapper`), docstring and signature in place, so
   registration by name and signature inspection both break.

## What you know now

- `def` creates an object and binds a name: functions live in dicts,
  flow through arguments and come back as return values, which is what
  first-class means and what keys, callbacks, dispatch tables and
  decorators all rest on.
- Binding is positional left-to-right, then keywords, then defaults
  evaluated once at definition time — so mutable defaults are shared
  state and get the `None`-sentinel fix, while `/` and `*` mark the
  parameters callers may not (or must) name.
- `*args` and `**kwargs` collect into a tuple and a dict; the same
  stars unpack at call sites; and forwarding `*args, **kwargs` is the
  skeleton of every wrapper — with unexpected keywords meant to raise,
  not disappear.
- A closure is code plus its captured environment: nested functions
  keep enclosing variables alive, `nonlocal` is required to rebind
  them, and late binding means loop variables are read when the
  function runs — fixed by binding values at creation.
- First-class functions have four everyday shapes — key/predicate,
  dispatch table, factory/`partial`, callback — and each replaces a
  hand-written chain with a value you can inspect and extend.
- `lambda` belongs on one-line keys and predicates; anything needing a
  name or more than one expression is a `def`, because anonymity shows
  up in every traceback as `<lambda>`.
- Function objects expose `__name__`, `__doc__`, `__defaults__`,
  `__kwdefaults__` and a full `inspect.signature` — the data
  frameworks build CLIs, validation and registries from, and the data
  decorators must copy with `functools.wraps`.

Next: Iterators and generators — chapter 12: the protocol under every
`for` loop, `yield`, generator pipelines, and laziness as a design tool.
