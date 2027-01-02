---
layout: default
title: Decorators and metaprogramming
parent: Python
nav_order: 15
---

# Decorators and metaprogramming

Every framework you use is built on one trick: a function that takes your
function and hands back a different one. `@property`, `@staticmethod`,
`@dataclass`, `@pytest.fixture`, Django's `@login_required` — same
machinery, different wrappers. This chapter builds that machinery from
scratch: writing decorators with and without arguments, what
`functools.wraps` actually saves you, classes that act like functions,
descriptors — the protocol under `property` itself — and finally where the
framework magic lives: metaclasses, registries and `__init_subclass__`.
Keep `scratch.py` open; every output is in the comments.

## 15.1 The decorator is an assignment

A decorator is an ordinary callable that takes a function and returns
another function. There is no special syntax underneath: `@deco` above a
`def` is exactly the assignment that follows it, executed at `def` time:

```python
import functools

def logged(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        print("calling", fn.__name__)
        return fn(*args, **kwargs)
    return wrapper

@logged
def add(a, b):
    return a + b

print(add(2, 3), add.__name__)

# Output: calling add
#         5 add
```

Read the last two lines of the decorator: `wrapper` closes over `fn`
(chapter 11's closure), and `logged` returns the wrapper — so after
`@logged`, the name `add` is bound to `wrapper`, not to the original
function. Calling `add(2, 3)` therefore runs the wrapper first, which
prints, then delegates. `add` *is* `wrapper` now; the original lives
inside it. Without `functools.wraps`, `add.__name__` would report
`wrapper` — which is why introspection tools, help() and every framework
that reads `__name__` would see the wrong name. `wraps` copies
`__name__`, `__doc__`, `__module__`, `__qualname__` and `__wrapped__`
from the inner function to the wrapper, and it is the one line that makes
decorated code behave like the code you wrote.

The desugaring rule, once, precisely — `@logged def add(...)` is
executed as a plain `def` followed by `add = logged(add)`. Both
spellings produce the same object:

```python
def deco(fn):
    def wrapper(*args, **kwargs):
        return fn(*args, **kwargs)
    return wrapper

@deco
def add(a, b):
    return a + b

def add_manual(a, b):
    return a + b
add_manual = deco(add_manual)   # exactly what @deco executes

print(add(2, 3), add_manual(2, 3))

# Output: 5 5
```

Two consequences follow immediately. The decorator runs **once**, at
definition time — not on each call — so setup work (building a cache,
registering a name) belongs there and per-call work belongs in `wrapper`.
And because the decorated name is rebound, anything that imported the
function *before* the decorator ran keeps the undecorated object; module
import order is the decorator's hidden variable.

## 15.2 Decorators that accept anything

A wrapper that hardcodes a signature breaks the first time someone passes
keyword arguments or a different number of parameters. The pattern that
survives everything is `*args, **kwargs` in, one delegation out — and
`functools.wraps` to keep the metadata honest:

```python
import functools

def traced(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        print(f"call {fn.__name__}{args} {kwargs}")
        result = fn(*args, **kwargs)
        print(f" -> {result!r}")
        return result
    return wrapper

@traced
def area(w, h, unit="m2"):
    return w * h

print(area(3, 4))
print(area(3, 4, unit="m3"))

# Output: call area(3, 4) {}
#          -> 12
#         12
#         call area(3, 4) {'unit': 'm3'}
#          -> 12
#         12
```

`area(3, 4, unit="m3")` reaches the original untouched: positional
arguments flow through `args`, keywords through `kwargs`, and the return
value flows back. Drop `**kwargs` and the keyword call dies inside the
wrapper; drop the `return` and every function silently returns `None` —
the two bugs you will write yourself, once each.

`functools.wraps` is not cosmetic either. Chapter 16 will read
`inspect.signature()` of functions; with `wraps`, the signature is
inherited from the wrapped function through `__wrapped__`:

```python
import functools
import inspect

def deco(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        return fn(*args, **kwargs)
    return wrapper

@deco
def f(a, b=2):
    return a + b

print(f.__name__, inspect.signature(f), f.__wrapped__ is not None)
print(f(1))

# Output: f (a, b=2) True
#         3
```

Without `wraps`, `__name__` is `wrapper` and `signature()` reports
`(*args, **kwargs)` — every tool that validates your function's
parameters sees a shrug. One more habit: decorators that take arguments
return `wrapper`, decorators that do not return the wrapper *directly* —
never `@deco()` on the definition unless `deco` itself is the decorator.

## 15.3 Decorators with arguments

`@repeat(3)` looks like one call, but it is two: `repeat(3)` runs first
and must return something that then receives the function. That is a
**decorator factory** — three nested functions, each with one job:

```python
import functools

def repeat(times):
    def deco(fn):                     # receives the function
        @functools.wraps(fn)
        def wrapper(*args, **kwargs): # runs on each call
            return [fn(*args, **kwargs) for _ in range(times)]
        return wrapper
    return deco

@repeat(3)
def ping():
    return "pong"

print(ping())

# Output: ['pong', 'pong', 'pong']
```

Trace the evaluation: `repeat(3)` runs once and returns `deco`; Python
then executes `ping = deco(ping)`, which returns `wrapper`; the name
`ping` is bound to `wrapper`. The `times` argument lives in the closure
of `deco`, so each application of the factory gets its own `times`.
Adding an argument to a decorator never changes this shape — you only add
a level of nesting: `@deco(arg)` is `deco(arg)(fn)`.

The same shape gives you a decorator that remembers things on the
function object itself. The wrapper is a function, so it can carry
attributes:

```python
import functools

def count_calls(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        wrapper.calls += 1
        return fn(*args, **kwargs)
    wrapper.calls = 0
    return wrapper

@count_calls
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(10), fib.calls)

# Output: 55 177
```

`wrapper.calls` is state hanging off the decorated function: the
recursive `fib` calls go through the same wrapper, so the counter sees
all 177 calls — the naive recursion of chapter 11, now observable. This
is the technique behind `functools.lru_cache`'s `cache_info()` (§15.5)
and behind every "how many times was this endpoint hit" counter in a web
framework: the decorator owns the bookkeeping, the wrapped function
stays pure.

## 15.4 Classes as decorators

A class can do the decorator's job if instances are callable — one
`__call__` away from being a function. The advantage is structure: the
instance *is* the wrapper, so its state is obvious:

```python
import functools

class CountCalls:
    def __init__(self, fn):
        functools.update_wrapper(self, fn)   # class-level wraps
        self.fn = fn
        self.count = 0

    def __call__(self, *args, **kwargs):
        self.count += 1
        return self.fn(*args, **kwargs)

@CountCalls
def work():
    return "done"

print(work(), work(), work.count)

# Output: done done 2
```

`@CountCalls` executes `work = CountCalls(work)` — the decorator
replaces the function with an *instance*. Calls still work because the
instance defines `__call__` (chapter 06's data model), and the call
counter is plain instance state, no closure tricks needed.
`functools.update_wrapper(self, fn)` does what `wraps` does for
functions: it copies the metadata onto the instance so `work.__name__`
is still `work`. Note the difference from §15.3: a class decorator is
instantiated once per decorated object, exactly when the `def` runs.

Decorators also stack, and the order is bottom-up — the closest decorator
to the `def` applies first, then its result is passed to the one above:

```python
import functools

def bold(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        return "<b>" + fn(*args, **kwargs) + "</b>"
    return wrapper

def italics(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        return "<i>" + fn(*args, **kwargs) + "</i>"
    return wrapper

@bold
@italics
def hello(name):
    return f"hello {name}"

print(hello("ada"), hello.__name__)

# Output: <b><i>hello ada</i></b> hello
```

`@bold @italics def hello` is `hello = bold(italics(hello))` — the
italics wrapper is created first, so bold wraps it and bold ends up
outermost. Say it out loud as "bold of italics of hello" and the
rendered output follows: italics runs nearest the text, bold adds its
tags around the result. Reversing the two decorators reverses the tags.
Ordering matters, and reading bottom-up is the only reliable way.

## 15.5 The `functools` toolbox

You will never write these four yourself; knowing they exist saves an
afternoon each.

**`lru_cache`** memoizes on the arguments, which turns exponential
recursion into linear:

```python
import functools

@functools.lru_cache(maxsize=None)
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(30), fib.cache_info())

# Output: 832040 CacheInfo(hits=28, misses=31, maxsize=None, currsize=31)
```

`misses=31` is the 31 distinct inputs (0–30) computed exactly once each;
every other recursive entry hit the cache. Compare chapter 11's naive
`fib(30)`, which made 1.6 million calls. The catch: arguments must be
hashable (chapter 05 — a list argument raises `TypeError`), the cache
holds references forever with `maxsize=None`, and caching a function with
side effects runs it once and hides the rest — only pure functions
qualify.

**`partial`** freezes leading arguments, producing a new callable:

```python
from functools import partial

def power(base, exp):
    return base ** exp

square = partial(power, exp=2)
print(square(5), partial(power, 3)(4))

# Output: 25 81
```

`square` is a function of one argument where `exp` is already bound —
the callback-shaped tool for APIs that demand `f(x)` when you have
`f(x, config)`.

**`singledispatch`** turns one function into a family, dispatched on the
first argument's type:

```python
from functools import singledispatch

@singledispatch
def render(x):
    return f"generic {x!r}"

@render.register
def _(x: int):
    return f"int {x}"

@render.register
def _(x: list):
    return f"list of {len(x)}"

print(render(7), render([1, 2]), render("s"))

# Output: int 7 list of 2 generic 's'
```

Registration is by type annotation — this is where decorators meet
chapter 16's type hints, and it is the same idea as chapter 07's
polymorphism, moved from methods to a single function. Add
`@something.register` for each new type without touching the callers.

**`update_wrapper`** is the primitive `wraps` is built from — you saw it
doing its job on the class decorator in §15.4, and it is what you reach
for when the wrapper is not a function (a class instance, a callable
object).

## 15.6 Descriptors: where `property` comes from

A **descriptor** is any object with a `__get__` method (and optionally
`__set__`), assigned to a class attribute. Attribute access on an
instance consults it — chapter 03's `obj.attr` is a method call, and this
is the method it finds:

```python
class Validated:
    def __set_name__(self, owner, name):
        self.name = name           # attribute name, set automatically

    def __get__(self, obj, objtype=None):
        if obj is None:
            return self             # class access: give back the descriptor
        return obj.__dict__.get(self.name)

    def __set__(self, obj, value):
        if not isinstance(value, int):
            raise TypeError(f"{self.name} must be int")
        obj.__dict__[self.name] = value

class Config:
    port = Validated()

c = Config()
c.port = 8080
print(c.port, type(Config.port).__name__)
try:
    c.port = "8080"
except TypeError as e:
    print("TypeError:", e)

# Output: 8080 Validated
#         TypeError: port must be int
```

Three pieces of protocol fall out of that block. `__set_name__` is
called by the class body machinery once, at class creation, with the
attribute's name — the descriptor stores its own storage key without
being told twice. `__get__` receives the instance (or `None` for class
access, where returning `self` lets `Config.port` show the descriptor)
and the owner class. `__set__` intercepts every assignment, which is
where validation lives: `"8080"` never reaches the instance dict.

Now the reveal: **`property` is just a descriptor** with `__get__`,
`__set__` and `__delete__`, and everything you did in chapter 06 with
`@property` is this protocol pre-written:

```python
class Celsius:
    def __init__(self, value=0.0):
        self._value = float(value)

    def __get__(self, obj, objtype=None):
        return self._value

    def __set__(self, obj, value):
        self._value = float(value)

class Temperature:
    boiling = Celsius(100)

t = Temperature()
print(t.boiling, type(Temperature.__dict__["boiling"]).__name__)

# Output: 100.0 Celsius
```

One subtlety decides who wins between a descriptor and the instance
dict: **data descriptors** (those with `__set__`) beat the instance
dict; plain instance attributes beat **non-data descriptors** (those
with only `__get__`). Functions are non-data descriptors, which is why
you can shadow a method with an instance attribute — and why `property`,
having `__set__`, cannot be shadowed:

```python
class NonData:
    def method(self):
        return "class version"

nd = NonData()
nd.method = lambda: "instance version"
print(nd.method())

class Data:
    def __init__(self):
        self.__dict__["prop"] = "instance dict"

    @property
    def prop(self):
        return "descriptor wins"

print(Data().prop)

# Output: instance version
#         descriptor wins
```

Both results are the same rule from opposite sides: `method` is a
function (non-data), so the instance dict wins; `prop` is a `property`
(data descriptor), so it wins over the dict entry the constructor
planted. `classmethod`, `staticmethod` and `functools.cached_property`
are all descriptors too — every time you type `@` on one of them, you
are attaching an object with a `__get__` to a class.

## 15.7 Where the framework magic lives

Metaprogramming is code that writes code — and most "magic" you meet is
one of three patterns, in ascending order of subtlety.

**Registries via decorators.** A decorator's ability to run at definition
time makes it a registration mechanism: the class exists, the decorator
files it, the framework never sees the class directly.

```python
registry = {}

def register(name):
    def deco(cls):
        registry[name] = cls
        return cls
    return deco

@register("json")
class JsonHandler:
    pass

print(sorted(registry))

# Output: ['json']
```

That is the whole of `@app.route("/path")`, `@pytest.fixture`'s sibling
plugins, and every "declare once, discovered later" API. The class comes
back unchanged, so it is still usable by its own name.

**`__init_subclass__`** is the modern, no-metaclass way to hook class
creation — the base class runs code each time a subclass is defined:

```python
class Plugin:
    subclasses = []

    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        Plugin.subclasses.append(cls.__name__)

class A(Plugin):
    pass

class B(Plugin):
    pass

print(Plugin.subclasses)

# Output: ['A', 'B']
```

Compared to the decorator registry, this one needs no `@` at the
subclass site and covers everything that inherits. Prefer it whenever
the rule is "every subclass of X", and reach for the decorator when only
*some* classes should register.

**Metaclasses** are the last resort: a class's class. `type` builds
every class you write; give a class `metaclass=Tracer` and its classes
are built by *your* subclass of `type`, which can rewrite the class
before it exists:

```python
class Tracer(type):
    def __new__(mcls, name, bases, ns):
        cls = super().__new__(mcls, name, bases, ns)
        cls._created = True
        return cls

class Widget(metaclass=Tracer):
    pass

print(Widget._created, type(Widget).__name__)

# Output: True Tracer
```

`__new__` receives the namespace — a plain dict of what the class body
defined — and returns the finished class. That is how ORMs turn
class attributes into database columns and how `abc.ABCMeta` enforces
abstract methods. It is also the point of no return: metaclass conflicts
(two bases with different metaclasses) are a bug you fix by deleting
code. `__init_subclass__` and decorators cover most needs; a metaclass
is justified only when you must alter classes you did not write the
`@` on.

The mental model that ties the chapter together: **`def` is an
assignment that builds a function, `@` is an assignment that rebinds it,
and attribute lookup is a method call that objects can intercept.**
Decorators rebind, descriptors intercept, metaclasses intercept class
creation — three layers of the same idea, and all of them plain Python
you can read in the standard library when the framework docs run out.

## Where this shows up in real projects

1. **Web frameworks** — `@app.route`, `@login_required`, `@validate`
   are decorator factories registering or wrapping your view; Django's
   model fields and `@property`-style columns are descriptors doing
   validation on assignment.
2. **Test frameworks** — `@pytest.fixture` and `@pytest.mark.parametrize`
   are decorators that hand pytest metadata about your function;
   `@unittest.mock.patch` wraps a call to swap a dependency.
3. **Performance** — `@functools.lru_cache` on expensive pure functions
   (parsing, DB lookups keyed by id), `@functools.cached_property` for
   computed attributes, `@functools.singledispatch` to replace chains of
   `isinstance`.
4. **Your own code** — `@retry(times=3)`, `@timer`, `@require_auth`,
   `@register("csv")`: cross-cutting concerns written once, applied with
   one line, and invisible in the function body they protect.
5. **Libraries that read your classes** — dataclasses, ORMs and
   serializers scan `__annotations__` and `__set_name__` to discover
   fields; knowing that explains why class-body order and defaults
   behave the way they do.

## Common mistakes

- **Forgetting `functools.wraps`.** `__name__` becomes `wrapper`,
  `inspect.signature` reports `(*args, **kwargs)`, and any framework
  reading metadata misbehaves. Fix: `@functools.wraps(fn)` on every
  wrapper, every time.
- **Dropping `return` in the wrapper.** The decorated function "works"
  but every call returns `None`. Fix: delegate with `return fn(...)`.
- **Doing per-call work in the decorator body.** The body runs once at
  import time; a timer that starts there measures nothing useful. Fix:
  setup in the decorator, work in the wrapper.
- **Confusing the nesting levels of a decorator factory.** Adding
  `times` to `@repeat` directly silently makes `times` the function.
  Fix: three levels — `def deco(times): def deco(fn): def wrapper`.
- **Reordering stacked decorators by reading top-down.** `@bold
  @italics` puts bold *outside*; flipping them flips the output. Fix:
  read bottom-up and say "outermost of innermost of".
- **Caching a non-pure or unhashable call.** `lru_cache` on a function
  with side effects runs it once ever; a list argument raises
  `TypeError`. Fix: hashable arguments, pure bodies, or a manual dict.
- **Assuming `property` is special syntax.** It is a descriptor with
  `__set__`, and forgetting that data descriptors beat the instance dict
  leads to "my attribute assignment silently does nothing". Fix: put
  validation in `__set__`, storage in `obj.__dict__`.
- **Reaching for a metaclass first.** Metaclass conflicts and MRO
  puzzles cost more than they save. Fix: `__init_subclass__` for
  subclass rules, a decorator for selective registration, metaclass
  only as a last resort.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **Watch the desugaring.** Run §15.1's `logged` block, then remove
   `@functools.wraps(fn)` and print `add.__name__` and `add.__doc__`.
   **Observe:** `calling add / 5 add` with wraps; `wrapper` and
   `None` without — the function still works, but every tool that reads
   its name now lies.
2. **Break the wrapper's delegation.** Run §15.2's `traced` block, then
   delete the `return` from `wrapper`, then delete `**kwargs`.
   **Observe:** `-> 12` then `None` as the printed result once the
   return is gone, and a `TypeError` on `area(3, 4, unit="m3")` once
   keywords cannot pass through — both bugs invisible until a caller
   hits them.
3. **Count the levels.** Run §15.3's `repeat` block, then try
   `@repeat` with no parentheses (`def repeat(times)` receiving the
   function directly) and add a second argument to the factory.
   **Observe:** `['pong', 'pong', 'pong']` from the working version;
   with bare `@repeat` the function object lands in `times` and the
   first call fails — the signature of the factory tells you how many
   `def`s to expect.
4. **Flip the stack.** Run §15.4's `bold`/`italics` block, then swap the
   two decorators.
   **Observe:** `<b><i>hello ada</i></b>` becomes
   `<i><b>hello ada</b></i>` — one swap, mirrored tags; the decorator
   nearest the `def` runs first.
5. **Cache on purpose.** Run §15.5's `lru_cache` block, then call
   `fib.cache_clear()` and check `cache_info()` again; then decorate a
   function that appends to a list and call it three times.
   **Observe:** `misses=31` before the clear and `currsize=0` after;
   the side-effecting function runs once and only once — which is
   exactly the bug when you expected three runs.
6. **Intercept assignment.** Run §15.6's `Validated` block, then print
   `c.__dict__` after `c.port = 8080`, and set `c.port` from a subclass
   instance.
   **Observe:** `{'port': 8080}` — the descriptor stored the value in
   the instance dict rather than on itself — and the same validation
   applies below the class that declared it, because the descriptor
   lives on the base class.
7. **Register, then discover.** Run §15.7's registry and
   `__init_subclass__` blocks, then register a second class under the
   same name and add a `print` inside `__init_subclass__`.
   **Observe:** `['json']` then `['json']` again — the dict key was
   silently overwritten by the second registration — and the subclass
   hook prints at *class definition time*, before any instance exists.
   Both are the "runs at definition time" rule from §15.1 showing up
   in a different costume.

## Questions

1. State the assignment rule: what does `@deco def f(...)` execute as,
   when does the decorator body run, and what object is the name `f`
   bound to afterwards? Why does that break code that imported `f` early?
2. What does `functools.wraps` copy, and what concretely goes wrong in
   `inspect.signature()` without it? Using §15.2's output, show that the
   wrapper forwards both positional and keyword arguments unchanged.
3. Explain why a decorator with arguments needs three nested functions,
   tracing `@repeat(3)` level by level. Where does `times` live, and why
   is it per-application rather than global?
4. How does a class decorator differ from a function decorator — what
   does `@CountCalls` bind the name to, and what makes it callable? What
   does `functools.update_wrapper(self, fn)` accomplish on an instance?
5. Give the ordering rule for stacked decorators and prove it against
   §15.4's output: why is `bold` outermost, and what would swapping the
   two lines do to the rendered string?
6. Compare `lru_cache`, `partial` and `singledispatch`: one sentence
   each on what problem it solves, plus the two conditions under which
   `lru_cache` is wrong to use.
7. Define a descriptor by its methods, explain the `obj is None` branch
   in `__get__`, and state the data-versus-non-data rule that decides
   whether the instance dict or the class attribute wins. Which one is
   `property`, and which is a plain function?
8. Name the three metaprogramming patterns from §15.7 in order of
   subtlety, give one framework example each, and say when
   `__init_subclass__` is the right tool versus a decorator registry
   versus a metaclass.

## Answers

1. `@deco def f(...)` runs the `def` first (binding `f` to the fresh
   function), then rebinds: `f = deco(f)`. The decorator body runs **once,
   at definition time** — module import — not per call, and afterwards
   `f` is whatever `deco` returned, typically the wrapper. Any module
   that imported the original `f` before this line executed holds the
   undecorated object, which is why import order matters and why
   decorators should not depend on being applied twice.
2. `wraps` copies `__name__`, `__doc__`, `__module__`, `__qualname__`,
   `__dict__` and sets `__wrapped__` to the original. Without it the
   wrapper's own `__name__` (`wrapper`) shows through and
   `inspect.signature()` reports `(*args, **kwargs)` instead of the real
   parameters, breaking signature-validating frameworks. §15.2 prints
   `f (a, b=2) True` with wraps, and `traced`'s output shows `args`
   arriving as `(3, 4)` and `kwargs` as `{'unit': 'm3'}` — both
   forwarded untouched to the original.
3. `@repeat(3)` is two applications: `repeat(3)` must return a
   decorator, so it needs `def deco(fn)` inside; `deco(fn)` must return
   the wrapper, so `def wrapper(*args, **kwargs)` goes inside that —
   three functions. Evaluation: `repeat(3)` → `deco`; `deco(ping)` →
   `wrapper`; `ping = wrapper`. `times` is a local of `repeat` captured
   by `deco`'s closure, so each `repeat(...)` call creates a fresh
   closure with its own `times`; making it global would make every
   application share one value.
4. A function decorator returns a function; a class decorator is called
   with the class and here *instantiates* it — `work = CountCalls(work)`
   binds the name to an **instance**. Calls work because the instance
   defines `__call__`, so `work(...)` is `instance.__call__(...)`, and
   the call counter is ordinary instance state rather than a closure.
   `update_wrapper(self, fn)` performs `wraps`'s metadata copy onto the
   instance, so `work.__name__` and friends still report the original
   function's identity.
5. Stacked decorators apply **bottom-up**: `@bold @italics def hello`
   is `hello = bold(italics(hello))`, so italics wraps the original
   first and bold wraps that result — bold ends up outermost and adds
   its tags last, around the already-italicized text. §15.4 prints
   `<b><i>hello ada</i></b>`. Swapping the two decorator lines swaps
   which wrapper is outermost and the tags come out mirrored:
   `<i><b>hello ada</b></i>`.
6. `lru_cache` memoizes results by argument — pure, hashable functions
   whose recomputation costs more than a dict lookup; `partial` freezes
   leading arguments to reshape a callable for an API expecting a
   different arity; `singledispatch` selects an implementation by the
   first argument's type, replacing `isinstance` chains. `lru_cache` is
   wrong when the function has side effects (it runs once, ever) or when
   arguments are unhashable (`TypeError`), and its cached values hold
   references for as long as the cache lives.
7. A descriptor is an object with `__get__` (and optionally `__set__`)
   assigned as a class attribute; attribute lookup on an instance finds
   it and calls `__get__(obj, objtype)`. The `obj is None` branch
   handles **class access** (`Config.port`), returning `self` so the
   descriptor itself is visible instead of a `None`. The rule: data
   descriptors (with `__set__`) win over the instance dict; otherwise
   the instance dict wins over non-data descriptors (only `__get__`).
   `property` is a data descriptor; a plain function is a non-data
   descriptor — which is why `nd.method = lambda` shadows it and the
   dict entry for `prop` does not.
8. In order: (1) **decorator registries** — a decorator files the class
   at definition time, as `@app.route` does for URL routes;
   (2) **`__init_subclass__`** — the base class runs code for every
   subclass, as plugin systems and test discovery do, with no `@`
   needed; (3) **metaclasses** — a custom `type` subclass that rewrites
   classes as they are created, as ORMs turn fields into columns. Use
   `__init_subclass__` when the rule applies to *all* subclasses, a
   decorator when only *some* classes opt in, and a metaclass only when
   classes must be altered at creation and neither hook reaches them.

## What you know now

- A decorator is an assignment: `@deco def f` runs the `def` then
  `f = deco(f)`, the body executes once at definition time, and
  `functools.wraps` is what keeps `__name__`, docs and
  `inspect.signature()` pointing at the original function.
- Wrappers delegate through `*args, **kwargs` and must `return`; a
  decorator with arguments is three nested functions — factory, wrapper
  maker, wrapper — and state can hang on the wrapper as attributes
  (`fib.calls`) or live in closures (`times`).
- Classes become decorators with `__call__` and
  `functools.update_wrapper`; stacked decorators apply bottom-up, so
  reading them top-down predicts the output backwards.
- `functools` supplies the everyday toolbox: `lru_cache` (pure,
  hashable, `cache_info`/`cache_clear`), `partial` (freeze leading
  arguments), `singledispatch` (type-based dispatch), `update_wrapper`
  (the primitive under `wraps`).
- A descriptor is `__get__`/`__set__` on a class attribute, with
  `__set_name__` receiving its name; `property` is one, data descriptors
  beat the instance dict and functions lose to it — which is the whole
  of `@property`, `classmethod` and `cached_property`.
- Framework magic is three patterns: decorator registries for opt-in
  classes, `__init_subclass__` for subclass-wide rules, metaclasses for
  rewriting class creation — in increasing order of subtlety and cost.
- The model: `def` builds, `@` rebinds, attribute access is a method
  call objects can intercept — decorators rebind, descriptors intercept,
  metaclasses intercept creation, all in plain readable Python.

Next: Typing and introspection — chapter 16: type hints that the checker
actually believes, `inspect`, `getattr`, and reading objects at runtime.
