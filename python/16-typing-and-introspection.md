---
layout: default
title: Typing and introspection
parent: Python
nav_order: 16
---

# Typing and introspection

Python will not stop you from passing a string where an integer belongs —
it never has — but type hints tell a checker what you meant, and the code
that reads itself back at runtime (serializers, routers, ORMs, your own
CLI) needs the other half: looking inside objects while the program runs.
This chapter covers annotations as data rather than enforcement, the
subset of type language the checker actually believes, `inspect` for
signatures and sources, `getattr`/`dir`/`__dict__` for reading objects by
name, and the runtime type checks — `isinstance`, `TypedDict`,
`runtime_checkable` protocols — that keep dynamic code honest. Keep
`scratch.py` open; every output is in the comments.

## 16.1 Annotations are data, not checks

An annotation is a label attached to a parameter or return value, stored
on the function object in `__annotations__`. It is evaluated at `def`
time like any other expression, and nothing in the interpreter acts on
it:

```python
def area(w: float, h: float) -> float:
    return w * h

print(area.__annotations__)
print(area(3, 4), area("ab", 2))

# Output: {'w': <class 'float'>, 'h': <class 'float'>, 'return': <class 'float'>}
#         12 abab
```

`area("ab", 2)` runs and returns `"abab"`: the annotations did not
raise, coerce or warn. They are a dict of expressions — exactly the kind
of data chapter 15's frameworks read — and enforcement, if you want it,
comes from a separate tool that reads the file statically. That split is
the whole design: **the runtime ignores hints; a checker believes them
enough to report mismatches.** Two consequences: hints never cost
runtime performance (they are not evaluated on call), and a wrong hint
is not a bug your tests will catch — it is a bug the checker will.

Annotations also make signatures self-documenting without touching the
body:

```python
def find(items: list[str], wanted: str) -> str | None:
    for it in items:
        if it == wanted:
            return it
    return None

print(find(["a", "b"], "b"), find(["a"], "z"))

# Output: b None
```

`list[str]` and `X | None` are the modern spellings (3.9/3.10+); the
older `List[str]` and `Optional[str]` from `typing` mean the same thing
and appear in older code. Since hints are just expressions, `from
__future__ import annotations` can defer their evaluation to strings —
which is why reading hints back at runtime needs care (§16.3).

## 16.2 The type language the checker believes

A checker is only as good as the annotations, and some constructs carry
real information while others say "stop looking". The set worth knowing,
with what each one buys:

```python
from typing import Any, Literal, TypedDict

def loose(x: Any) -> Any: return x   # checker stops checking
def strict(x: int) -> int: ...

def mode(flag: bool) -> Literal["ro", "rw"]:
    return "rw" if flag else "ro"

class User(TypedDict):
    id: int
    name: str

u: User = {"id": 1, "name": "ada"}
print(mode(True), u["name"], loose("anything"), loose(42))

# Output: rw ada anything 42
```

Four annotations, four levels of trust. `int` in, `int` out: the checker
will flag a caller passing a `str` and a body returning a `list`. `Literal`
narrows to a fixed set of values, so returning `"mx"` from `mode` is an
error — that is how APIs encode their actual contract. `TypedDict` says
"this dict has these keys with these types", which is the shape of every
JSON payload you parse, without wrapping it in a class. And `Any` is the
escape hatch: the checker treats it as compatible with everything, in
both directions, so it compiles but checks nothing downstream — a typed
hole in an untyped wall.

Two more members of the everyday set:

```python
from typing import Callable, Iterable

def twice(fn: Callable[[int], int], x: int) -> int:
    return fn(fn(x))

def total(xs: Iterable[float]) -> float:
    return sum(xs)

def inc(n: int) -> int:
    return n + 1

print(twice(inc, 1), total([1.5, 2.5]))

# Output: 3 4.0
```

`Callable[[int], int]` reads left to right as a function taking one int
returning an int — parameters in, return out, brackets around the
parameter list. `Iterable[float]` accepts any source of floats (list,
tuple, generator — chapter 12's protocol), which is the correct hint for
a function that only loops: annotate with the *narrowest* protocol the
body actually uses, and every container type keeps working.

Where hints stop being useful, the checker says so rather than guessing.
`cast` is a deliberate lie that silences it for one expression:

```python
from typing import cast

value = cast(int, "not really an int")
print(value, type(value).__name__)

# Output: not really an int str
```

`cast` does nothing at runtime — no conversion, no check — it only
tells the checker to treat `value` as `int`. Use it at the boundary of
dynamic code you have verified by hand, and treat every `cast` and every
`# type: ignore` as a note-to-self: the checker stopped looking exactly
here.

## 16.3 Reading hints back at runtime

Hints live in `__annotations__`, but the checker lives in a separate
program — running your code does not type-check it. To *run* checks or
build something from hints (a validator, a serializer, a router), you
read them back, and `typing.get_type_hints` is the tool that resolves
what plain attribute access cannot:

```python
from typing import get_type_hints

def connect(url: str, timeout: int = 5) -> None: ...

print(connect.__annotations__)
print(get_type_hints(connect))

# Output: {'url': <class 'str'>, 'timeout': <class 'int'>, 'return': None}
#         {'url': <class 'str'>, 'timeout': <class 'int'>, 'return': <class 'NoneType'>}
```

Two details in that pair. The raw dict keeps `None` — a `-> None`
annotation *is* the literal `None` object — while `get_type_hints`
normalizes it to `NoneType`, which is what a consumer doing
`isinstance(result, hints["return"])` needs. And here both spellings
agree because the annotations are plain names. They disagree the
moment hints are strings — the `from __future__ import annotations`
mode where every annotation becomes a quoted string at `def` time, or a
forward reference to a class defined later in the file:

```python
from __future__ import annotations
from typing import get_type_hints

def locate(x: int, y: int) -> Point:
    return Point(x, y)

class Point:
    def __init__(self, x: int, y: int):
        self.x, self.y = x, y

print(locate.__annotations__)
print(get_type_hints(locate))

# Output: {'x': 'int', 'y': 'int', 'return': 'Point'}
#         {'x': <class 'int'>, 'y': <class 'int'>, 'return': <class '__main__.Point'>}
```

`locate.__annotations__` holds the literal strings — unresolved names
that would break any consumer expecting classes — while `get_type_hints`
evaluates them in the function's module namespace, following
`Point` to the real class. The rule: **attribute access gives you the
raw text, `get_type_hints` gives you resolved objects.** Anything that
builds behavior from hints (dataclasses do, and so does every
validation library) calls `get_type_hints`, not `__annotations__`.

One warning about mutating them: `__annotations__` is a plain dict on
3.14 and you *can* write to it, but changing hints at runtime changes
nothing the checker already said and nothing the runtime enforces — you
would be editing documentation. Write hints once, read them with
`get_type_hints`, and let the checker see the file.

## 16.4 `inspect`: signatures, sources, members

`inspect` is the standard library's module for reading Python objects
back — functions, classes, frames. Its everyday center is
`signature()`, which gives you the parameters as objects rather than
text:

```python
import inspect

def area(w, h, unit="m2") -> float:
    """Compute area."""
    return w * h

sig = inspect.signature(area)
print(sig)
print(list(sig.parameters))
print(sig.bind(3, 4, unit="m3").arguments)
print(inspect.isfunction(area), inspect.ismethod(area))

# Output: (w, h, unit='m2') -> float
#         ['w', 'h', 'unit']
#         {'w': 3, 'h': 4, 'unit': 'm3'}
#         True False
```

`signature()` formats like the `def` line; `sig.parameters` is an
ordered mapping of `Parameter` objects, each with `.kind`, `.default`
and `.annotation`; `bind()` *validates* an argument set against the
signature and raises `TypeError` on a mismatch without calling the
function — which is exactly how decorators forward calls they did not
write (chapter 15) and how frameworks check "does this handler accept
the arguments I have?". `isfunction` is `True` for the plain function
and `False` for the bound method form; `ismethod` is the reverse on an
instance.

For the rest of the toolbox, membership questions:

```python
import inspect

class Demo:
    def method(self): pass
    @classmethod
    def cmeth(cls): pass
    @staticmethod
    def smeth(): pass

print([n for n, _ in inspect.getmembers(Demo, predicate=inspect.isfunction)])
print([n for n, _ in inspect.getmembers(Demo, predicate=inspect.ismethod)])
print(inspect.getsource(Demo.method).splitlines()[0].strip())

# Output: ['method', 'smeth']
#         ['cmeth']
#         def method(self): pass
```

`getmembers(object, predicate=...)` filters the `dir()` listing (§16.5)
by a type predicate — functions here, methods there, and note that
`classmethod` shows up under `ismethod` because accessing it on the
class produces a bound method, while `staticmethod` stays a function.
`getsource` returns the definition's text straight from the file, which
is what test reporters and REPL `?` help use; it raises `OSError` for
anything without source (builtins, objects from the interactive
prompt), so treat it as a convenience, not a guarantee.

The same module answers the coroutine question the async code of chapter
14 kept needing:

```python
import inspect

async def maybe():
    return 1

def plain():
    return 2

print(inspect.iscoroutinefunction(maybe),
      inspect.iscoroutinefunction(plain))

# Output: True False
```

Decorated coroutines are the trap: a `functools.wraps`-using decorator
preserves the marker through `__wrapped__`, but a hand-rolled wrapper
that forgets `wraps` hides it — one more reason §15.2's discipline
exists.

## 16.5 `getattr`, `setattr`, `dir`, `__dict__`

Attribute access is a method call (chapter 03), so you can do it with a
*string*. `getattr(obj, name, default)` is the spelling that takes a
variable where `obj.name` would be a syntax error:

```python
class Robot:
    def __init__(self, name):
        self.name = name

r = Robot("ada")
print(getattr(r, "name"))
print(getattr(r, "colour", "grey"))
print(hasattr(r, "colour"))
setattr(r, "colour", "red")
print(r.colour, vars(r))
print([n for n in dir(r) if not n.startswith("_")])
try:
    getattr(r, "wings")
except AttributeError as e:
    print("AttributeError:", e)

# Output: ada
#         grey
#         False
#         red {'name': 'ada', 'colour': 'red'}
#         ['colour', 'name']
#         AttributeError: 'Robot' object has no attribute 'wings'
```

Five distinct tools in one block. `getattr` with a default returns
`"grey"` instead of raising — the right form when absence is normal.
`hasattr` is exactly "does `getattr` raise `AttributeError`?", nothing
more: it returns `False` for missing attributes and `True` for present
ones regardless of value. `setattr` writes an attribute by name, which
is what chapter 15's descriptors intercept. `vars(r)` is `r.__dict__`,
the instance's actual storage dict — proof that the attributes are just
dict entries — and `dir(r)` is the full name list including everything
inherited, hence the `startswith("_")` filter for the public surface.

The dynamic-call pattern this enables is the heart of every plugin
system: look the method up by a string the user or config supplied:

```python
class Engine:
    def start(self):
        return "vroom"
    def stop(self):
        return "silence"

e = Engine()
for name in ("start", "stop"):
    print(getattr(e, name)())

# Output: vroom
#         silence
```

`getattr(e, name)()` reads as "find the attribute called whatever is in
`name`, then call it". A dispatch table (a dict of callables, chapter
11) is usually the better design — it is greppable and the keys are
visible — but `getattr` wins when the attribute is defined by a class
you are walking, such as finding every `handle_*` method on a request
handler. The failure mode to remember: `getattr` with no default raises
`AttributeError`, so a typo in the name string becomes an exception at
the far end of the program, which is why the default or `hasattr` check
belongs at the boundary.

## 16.6 Runtime type checks: `isinstance` and friends

Static hints do not exist at runtime, so the places where dynamic code
meets untrusted input — CLI arguments, JSON bodies, plugin returns —
need real checks. `isinstance` is the primitive, and it works with the
abstract base classes from chapter 07:

```python
from collections.abc import Iterable

print(isinstance([1, 2], Iterable), isinstance(1, Iterable))
print(isinstance(True, int), isinstance("x", str))

# Output: True False
#         True True
```

`isinstance` walks the MRO, so `True` is an `int` (chapter 02's
subtlety) and every list is an `Iterable` — structural, not nominal,
wherever an ABC defines the structure. The rule from chapter 08 carries
over: check *behavior* (`Iterable`, `Sized`, your own `Protocol`), not
concrete classes, or you have rebuilt the inheritance trap in a new
place.

`typing` adds the one piece `isinstance` cannot see: a `Protocol`
declared with `@runtime_checkable` can be used in `isinstance`, checking
that the methods exist — the checker's structural typing made usable at
runtime:

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class Greeter(Protocol):
    def greet(self) -> str: ...

class Person:
    def greet(self) -> str:
        return "hello"

print(isinstance(Person(), Greeter))
print(isinstance({}, Greeter))

# Output: True
#         False
```

`Person` never inherited from `Greeter` and never mentioned it, yet the
check passes — the protocol cares only that a `greet` method exists.
Two limits to keep in mind: the runtime check tests **presence only**,
never the signature, so a `greet(self, n)` would also pass; and
`Protocol` classes without `@runtime_checkable` raise `TypeError` in
`isinstance` — the decorator is you accepting that shallower check.

The last runtime tool is the type itself: `type(obj)` for the exact
class, `obj.__class__` for the same thing as an attribute, and
`issubclass` for the hierarchy — but the discipline from chapter 08
still applies. `isinstance` against a base class or a protocol is
usually right; a chain of `type(x) is` checks against concrete classes
is the sign of code that should have been a method call.

## 16.7 Annotations as metadata: what frameworks build with them

Everything in this chapter converges on one pattern: **hints are
structured data about a class, available before any instance exists** —
and that is precisely what makes declarative frameworks possible. A
minimal serializer shows the whole loop: read `get_type_hints`, use the
key order, convert each value by its declared type:

```python
from typing import get_type_hints

def dump(obj) -> dict:
    hints = get_type_hints(type(obj))
    return {name: getattr(obj, name) for name in hints}

class Point:
    x: int
    y: int
    def __init__(self, x, y):
        self.x, self.y = x, y

print(dump(Point(1, 2)))

# Output: {'x': 1, 'y': 2}
```

Three chapters of machinery in eight lines: `get_type_hints` (§16.3)
supplies the field names in declaration order, `getattr` (§16.5) reads
each value by name, and the annotations themselves (§16.1) are the
schema. Point's class body has no `x: int` assignment — the annotation
alone *is* the field declaration, which is why dataclasses need only
annotations and why an ORM can turn `id: int` into a database column
without an instance ever having existed.

The same loop, with validation instead of conversion, is what a
`TypedDict`-shaped payload gets at an API boundary: pull the hints,
check each incoming key's value against them, reject before you build
objects from bad data. And the reason this is the chapter's closing
topic: the checker reads hints statically to protect you *before* the
code runs, and frameworks read them dynamically to build code *while*
it loads — one annotation, two consumers, and the only place they
disagree is the string form of §16.3, which is why `get_type_hints` is
the API both sides agree on.

## Where this shows up in real projects

1. **Validation and serialization** — dataclasses, pydantic and ORMs
   read `get_type_hints` to build fields, validators and table columns
   from bare annotations; your own `dump()` in §16.7 is the same loop.
2. **Web routing and CLI parsing** — `inspect.signature` decides which
   parameters a handler accepts and binds query arguments to names;
   `getattr` dispatches `handle_<verb>` methods by a string.
3. **Plugin systems** — `hasattr`/`getattr` probes for the interface a
   plugin must provide, `runtime_checkable` protocols as the documented
   contract, `getmembers` to enumerate what a loaded module offers.
4. **Type checking in CI** — mypy or pyright over the `src/` tree
   (chapter 17), `Literal` for config enums, `TypedDict` for payloads,
   `Any` quarantined to the dynamic edges.
5. **Debugging and tooling** — `inspect.signature` in error messages
   that show the real call shape, `getsource` in test failure reports,
   `vars()`/`dir()` in the debugger when you need to see what an object
   actually holds.

## Common mistakes

- **Expecting annotations to enforce anything.** `def f(x: int)` accepts
  a `str` at runtime with no error. Fix: run a checker (mypy/pyright) in
  CI, or validate with `isinstance` where input is untrusted.
- **Reading `__annotations__` where you need resolved types.** With
  `from __future__ import annotations` you get strings, and forward
  references stay names. Fix: `get_type_hints(fn)` for anything that
  consumes hints programmatically.
- **Annotating with `Any` to silence the checker.** It compiles, and
  every downstream value is unchecked — the error just moves. Fix: type
  the boundary properly, or `cast` one expression with a comment
  explaining why it is safe.
- **Checking concrete classes with `isinstance`.** `isinstance(x, list)`
  rejects any other sequence; a chain of `type(x) is` checks rebuilds
  the inheritance trap. Fix: check ABCs (`Iterable`) or a `Protocol`.
- **Forgetting `@runtime_checkable`.** Using a plain `Protocol` in
  `isinstance` raises `TypeError`. Fix: add the decorator and remember
  it tests method presence only, not signatures.
- **Using `hasattr` as a value check.** It answers "does the attribute
  exist?", not "is it truthy?" or "is it the right type?". Fix:
  `getattr(obj, name, None)` and test the value, or catch
  `AttributeError` explicitly.
- **Building a dispatch chain with `getattr` where a dict belongs.** A
  long `if/elif` over name strings is ungreppable and typos surface at
  runtime. Fix: a dict of callables when the keys are data; `getattr`
  only when walking a class's real attributes.
- **Treating hints as documentation only.** Unchecked hints drift until
  they are wrong, and then they lie with authority. Fix: wire the
  checker into CI so a stale annotation fails the build.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **Annotations do nothing.** Run §16.1's `area` block, then add
   `print(area.__annotations__["w"])` and call `area(None, [1])`.
   **Observe:** `<class 'float'>` printed from the dict, then `None` —
   no error, no coercion: the label was never consulted. Then run the
   same call through a checker (or delete the annotation and compare)
   to feel the difference between the two enforcement paths.
2. **Narrowing and escape hatches.** Run §16.2's `mode`/`TypedDict`
   block, then return `"mx"` from `mode` and assign `{"id": "1"}` to a
   `User` variable; run the `cast` block and `print(cast(int, "5") + 1)`.
   **Observe:** both wrong assignments run fine in plain Python — the
   errors only exist for the checker — while `cast` reveals its nature:
   `not really an int str` at runtime, and `TypeError` on `+ 1` because
   the cast converted nothing.
3. **Strings versus resolved hints.** Run §16.3's two blocks, then add
   a hint referring to a name that does not exist (`def bad() -> Nope`)
   and call `get_type_hints` on it.
   **Observe:** raw `__annotations__` handing back `'Point'` as a
   string, `get_type_hints` returning the real class, and a
   `NameError` from the bad forward reference — resolution is where
   typos in hints finally become loud.
4. **Bind before you call.** Run §16.4's signature block, then try
   `sig.bind(3)` and `sig.bind(3, 4, 5)`.
   **Observe:** `{'w': 3, 'h': 4, 'unit': 'm3'}` from the good call,
   `TypeError` from both bad ones — validation without execution, which
   is what lets a framework reject a bad request before running your
   handler.
5. **Attribute access by name.** Run §16.5's Robot block, then delete
   the default from `getattr(r, "colour", "grey")` before the `hasattr`
   line, and `del r.name` before `vars(r)`.
   **Observe:** `AttributeError` replacing the default once it is gone,
   and `vars()` shrinking as attributes come and go — the instance dict
   is the whole truth of the object, `dir()` merely lists it.
6. **Structural checks at runtime.** Run §16.6's Protocol block, then
   change `Person.greet` to take an extra parameter and re-run the
   `isinstance`; also try `isinstance(Person(), Greeter)` with the
   decorator removed.
   **Observe:** `True` either way — the runtime check saw a method
   named `greet` and stopped there, while the checker would have
   rejected the signature — and `TypeError` without
   `@runtime_checkable`: presence-only checking is opt-in.
7. **Build a tiny dumper.** Run §16.7's `dump` block, then add a third
   annotated field, an unannotated attribute set in `__init__`, and
   call `dump` on an object of a different class.
   **Observe:** the new annotated field appears (declaration order) —
   the unannotated one is invisible, because the schema *is* the
   annotations — and a class without hints dumps as `{}`: the framework
   sees exactly what you declared, nothing more.

## Questions

1. What are annotations at runtime — where are they stored, when are
   they evaluated, and what happens when you call `area("ab", 2)` from
   §16.1? Distinguish "the runtime ignores hints" from "the checker
   ignores hints".
2. Give the everyday type vocabulary with one example each:
   `Callable[[int], int]`, `Iterable[float]`, `Literal`, `TypedDict`,
   and `Any`. For each, say what the checker does with it — and what
   `cast` contributes that none of them do.
3. Why does `get_type_hints` exist when `__annotations__` already
   holds the data? Using §16.3's outputs, contrast the two spellings
   under `from __future__ import annotations` and state which one a
   framework should call and why.
4. What do `signature()`, `sig.parameters` and `sig.bind()` each
   return, and what does `bind` do when the arguments do not match?
   Explain why that makes `bind` the right tool for a decorator that
   must forward calls it did not write.
5. Using §16.4's output, explain why `getmembers(Demo,
   predicate=inspect.isfunction)` lists `method` and `smeth` but not
   `cmeth`, and what the `ismethod` query shows instead. When does
   `getsource` raise, and what do test reporters use it for?
6. Contrast `getattr(r, "name")`, `getattr(r, "colour", "grey")`,
   `hasattr`, `setattr`, `vars(r)` and `dir(r)` — one line each on
   what it returns or does, including how each one fails when the
   attribute is missing.
7. What does `@runtime_checkable` change about `isinstance` on a
   `Protocol`, and what two limitations does the runtime check have
   that the static check does not? Why does `Person` pass the check in
   §16.6 without ever inheriting from `Greeter`?
8. Walk through §16.7's `dump()` line by line: which chapter's
   machinery supplies the field names, which supplies the values, and
   why does an unannotated attribute not appear in the output? What
   does this pattern explain about how dataclasses and ORMs use class
   annotations?

## Answers

1. Annotations are a plain dict of expression results stored as
   `fn.__annotations__`, evaluated once when the `def` executes and
   attached to the function object — the runtime does nothing else with
   them. `area("ab", 2)` therefore runs normally and returns `"abab"`:
   no error, no coercion. The division of labor is deliberate: the
   **runtime** ignores hints entirely (so they cost nothing on each
   call), while a **checker** (mypy, pyright) reads the source
   statically and reports mismatches — meaning an annotation can be
   wrong without any test failing, which is why the checker must run in
   CI.
2. `Callable[[int], int]` — a function taking one `int` returning
   `int`; the checker checks both directions at the call site.
   `Iterable[float]` — any source of floats; the checker accepts lists,
   tuples and generators, so the hint stays as narrow as the body needs.
   `Literal["ro", "rw"]` — only those exact values; returning anything
   else is an error. `TypedDict` — a dict with fixed keys and per-key
   types, the shape of a JSON payload without a wrapper class; the
   checker validates each access. `Any` — compatible with everything;
   nothing downstream is checked. `cast` is different in kind: it
   changes nothing at runtime and checks nothing — it merely instructs
   the checker to treat one expression as a given type, a targeted,
   documented silencing.
3. `__annotations__` stores the raw expression results, which under
   `from __future__ import annotations` (or for forward references) are
   **strings** — `"Point"`, not the class — so a consumer expecting
   types gets text. `get_type_hints(fn)` evaluates those strings in the
   function's module namespace and returns resolved objects:
   §16.3 shows `{'x': 'int', ..., 'return': 'Point'}` from attribute
   access versus `{'x': <class 'int'>, ..., 'return': <class
   '__main__.Point'>}` from `get_type_hints`. Frameworks must call
   `get_type_hints` because they need the real objects to build
   validators, fields or columns — and it also surfaces `NameError`
   for hints that reference names which do not exist.
4. `signature()` returns a `Signature` object that formats like the
   `def` line (`(w, h, unit='m2') -> float`); `sig.parameters` is an
   ordered mapping of `Parameter` objects with kind, default and
   annotation; `sig.bind(*args)` checks the given arguments against
   that signature and returns a `BoundArguments` with `.arguments`
   filled in, raising `TypeError` on missing, extra or wrongly-kwarged
   arguments **without calling the function**. That makes `bind` ideal
   for decorators: they can validate and normalize a call, produce a
   precise error, and only then delegate — matching the wrapped
   function's real signature instead of a hardcoded `*args, **kwargs`
   guess.
5. `getmembers(Demo, predicate=inspect.isfunction)` lists `method` and
   `smeth` because a plain function and a `staticmethod` are functions
   when retrieved from the class, while `classmethod` accessed on the
   class produces a **bound method** — so it appears in the `ismethod`
   query (`['cmeth']`) and not the function query. `getsource` reads
   the definition's text from the file and raises `OSError` for objects
   without source (builtins, interactive-only objects); test reporters
   and REPL help use it to show the actual code next to a failure.
6. `getattr(r, "name")` — returns the attribute's value, raising
   `AttributeError` if missing. `getattr(r, "colour", "grey")` — same,
   but returns `"grey"` instead of raising when absent (absence is
   normal). `hasattr(r, "colour")` — returns `True`/`False`: exactly
   "would `getattr` raise?", nothing about the value. `setattr(r,
   "colour", "red")` — writes the attribute (what a descriptor
   intercepts), returns `None`. `vars(r)` — returns the instance's
   `__dict__` (raises `TypeError` for objects without one, e.g.
   `__slots__`). `dir(r)` — returns the sorted list of all attribute
   names including inherited and private ones; filter it for the public
   surface.
7. `@runtime_checkable` allows a `Protocol` to appear in `isinstance`
   at all — without it the call raises `TypeError`. The runtime check
   then verifies **presence of the methods only**, never their
   signatures or return types, and it does not check data attributes
   (only `isinstance`-visible methods), limitations the static checker
   does not have. `Person` passes because `Greeter` declares the
   structure — a `greet` method returning `str` — and `Person` has a
   `greet` method; protocols are structural by design (chapter 08), so
   no inheritance or registration is required or even consulted.
8. `dump` takes `get_type_hints(type(obj))` — the resolved annotation
   dict of the object's class — which supplies the **field names in
   declaration order** (§16.3/§16.1 machinery); the dict comprehension
   calls `getattr(obj, name)` for each name (§16.5), which supplies the
   **values** from the instance. An unannotated attribute does not
   appear because the loop iterates the *hints*, not `vars(obj)` — the
   class body's bare annotations are the entire schema. This is exactly
   how dataclasses (fields = annotated names) and ORMs (annotations →
   columns) work: the class's annotations are read before any instance
   exists to decide what the class is made of.

## What you know now

- Annotations are evaluated dict entries on the function, ignored by
  the runtime: `area("ab", 2)` runs fine, hints cost nothing per call,
  and enforcement belongs to a checker that reads the file statically.
- The checker's everyday vocabulary — `Callable`, `Iterable`,
  `Literal`, `TypedDict`, `Any`, `cast` — ranges from fully checked to
  fully unchecked, and each `cast`/`# type: ignore` marks where checking
  stopped.
- `get_type_hints` resolves what `__annotations__` stores raw: string
  hints and forward references become real objects, which is why
  frameworks call it and why a typo in a hint becomes a `NameError` at
  load time.
- `inspect.signature` gives parameters as objects, `bind()` validates
  arguments without executing, `getmembers` filters `dir()` by type
  predicate, and `getsource` pulls the text back out — with
  `iscoroutinefunction` the marker async code depends on.
- `getattr`/`setattr`/`hasattr`/`vars`/`dir` read and write objects by
  string name: defaults for absent attributes, `__dict__` as the real
  storage, `dir()` as the listing — and the string name means typos
  surface at runtime, so boundaries need defaults or explicit checks.
- `isinstance` with ABCs, `@runtime_checkable` protocols (presence
  only), `type()` and `issubclass` are the runtime half of the type
  story; behavior checks stay right, concrete-class chains stay wrong.
- Annotations are the schema declarative frameworks build on: read with
  `get_type_hints`, values pulled with `getattr`, and the class's
  declared fields exist before any instance does.

Next: Testing and packaging — chapter 17: `venv`, `pip`,
`pyproject.toml`, `pytest`, `ruff`, and the project layout that keeps a
codebase alive.
