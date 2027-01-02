---
layout: default
title: Protocols and composition
parent: Python
nav_order: 8
---

# Protocols and composition

Chapter 07 ended by asking what to do when the relationship you want is
"behaves like" rather than "is a". This chapter answers that with
`Protocol` — declare the methods you call, and any class that happens to
supply them qualifies, with no inheritance, no registration and no shared
base — plus `Enum`, which answers a different design question entirely
(*what are the legal values?*), plus the argument for composition over
inheritance made with receipts instead of slogans. Keep `scratch.py` open:
every output is in the comments, and the `TypeError`s are load-bearing.

## 8.1 What a Protocol declares

A `Protocol` is an interface written as a class that nobody inherits
from. The body lists the members a compatible object must have, `...` marks
them as required, and the type checker — not the interpreter — does the
enforcing:

```python
from typing import Protocol

class Speaker(Protocol):
    def speak(self) -> str: ...

class Dog:
    def speak(self) -> str:
        return "woof"

class Robot:
    def speak(self) -> str:
        return "beep"

def describe(s: Speaker) -> str:
    return f">> {s.speak()}"

print(describe(Dog()))              # Output: >> woof
print(describe(Robot()))            # Output: >> beep
print(Speaker in Dog.__bases__)     # Output: False
```

`Dog` and `Robot` never mention `Speaker`, yet both satisfy it: they have a
`speak` method with a compatible signature, so a checker (mypy, pyright,
`pyright --verifytypes`) accepts both call sites and rejects anything that
does not. That is **structural typing**: compatibility is decided by shape,
not by ancestry. It is the compile-time version of chapter 07's duck
typing, with one big difference — a mistake is reported where you *call*
the function, not three frames deep in production.

Two things a `Protocol` refuses to be. It cannot be instantiated:

```python
from typing import Protocol

class Speaker(Protocol):
    def speak(self) -> str: ...

Speaker()
# Output: TypeError: Protocols cannot be instantiated
```

And its annotations are not enforced at runtime, because annotations are
never enforced at runtime — chapter 02 said so, and here is the proof:

```python
from typing import Protocol

class Speaker(Protocol):
    def speak(self) -> str: ...

def describe(s: Speaker) -> str:
    return f">> {s.speak()}"

print(describe(42))
# Output: AttributeError: 'int' object has no attribute 'speak'
```

The `42` sails past the annotation and dies at the first method call. A
`Protocol` documents the contract and moves the complaint to the call site
*for checkers*; at runtime the contract still fails the way duck typing
fails, loudly and late. Treat the annotation as a promise the checker
keeps, not a guard the interpreter installs.

One more trap while we are here: a protocol may carry a method with a real
body, but structural matches do **not** inherit it — only the type checker
believes they do:

```python
from typing import Protocol

class Speaker(Protocol):
    def speak(self) -> str: ...

    def describe(self) -> str:
        return "a speaker"

class Dog:
    def speak(self) -> str:
        return "woof"

print(Dog().describe())
# Output: AttributeError: 'Dog' object has no attribute 'describe'
```

Default bodies in protocols are for type-checker documentation (and for
sub-protocols that *do* inherit the protocol explicitly). If you need the
body at runtime, put it in a mixin or a plain function, not in a
`Protocol`.

## 8.2 What the checker checks

A protocol member is a name plus a signature. To satisfy `Speaker`, an
object needs `speak` callable with no required extra arguments returning
something the checker accepts as `str`. Everything else is free:

- **Extra members are fine.** A class with ten methods still satisfies a
  one-method protocol. Protocols describe a minimum, never a maximum —
  which is why libraries can hand you rich objects that plug into tiny
  contracts.
- **Missing members fail at the call site.** The error names the protocol
  and the member, pointing at the line where the mismatch mattered.
- **Signatures are compared.** Unlike the runtime check in §8.3, the
  checker sees parameter names, defaults and return types. A `speak(self,
  extra)` implementation does not satisfy `speak(self)`, because callers
  of the protocol are not prepared to pass `extra`.

Protocols compose with each other, which is where the name starts paying
off:

```python
from typing import Protocol

class Resource(Protocol):
    def read(self) -> bytes: ...

class BinaryResource(Resource, Protocol):
    def checksum(self) -> int: ...

class Img:
    def read(self) -> bytes:
        return b"\x89PNG"

    def checksum(self) -> int:
        return 7

def verify(r: BinaryResource) -> int:
    return r.checksum() + len(r.read())

print(verify(Img()))    # Output: 11
```

`BinaryResource` inherits `Resource`'s members and adds one; `Img` must
supply both, and it never named either protocol. This is the pattern for
interface ladders in library code — a narrow protocol for the common case,
a sub-protocol for callers that need more — with zero runtime cost and no
hierarchy to keep consistent.

The practical payoff over `hasattr` checks and duck typing is one source
of truth. The contract lives in one class body, the checker reads it at
every call site, the IDE completes against it, and there is no second copy
of the requirement written as a comment. Chapter 07's `render(shape)` was
documented only by the attributes it happened to touch; `render(shape:
Shape)` documents it in a name you can grep.

## 8.3 `runtime_checkable`: isinstance for protocols

Contracts sometimes need to run at runtime — an `except` clause, a
dispatcher, a plugin registry. Decorating with `runtime_checkable` gives a
protocol an `isinstance` hook:

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class Closeable(Protocol):
    def close(self) -> None: ...

class File:
    def close(self):
        return None

class Bad:
    def close(self, mandatory):
        return "x"

print(isinstance(File(), Closeable))    # Output: True
print(isinstance(42, Closeable))        # Output: False
print(isinstance(Bad(), Closeable))     # Output: True — signature never checked
Closeable()
# Output: TypeError: Protocols cannot be instantiated
```

Read the third line carefully: `Bad.close` requires an argument no caller
of the protocol supplies, and `isinstance` still says `True`. The runtime
check is **presence of every member, nothing more** — no parameter counts,
no return types, no annotation matching. That is the whole difference from
§8.2: the checker verifies shape, `runtime_checkable` verifies that the
names exist.

Without the decorator, the check refuses to run:

```python
from typing import Protocol

class Closeable(Protocol):
    def close(self) -> None: ...

class File:
    def close(self):
        return None

isinstance(File(), Closeable)
# Output: TypeError: Instance and class checks can only be used with
#         @runtime_checkable protocols
```

(The decorator is explicit on purpose: it exists so that reading a
protocol tells you whether `isinstance` works on it.)

`issubclass` has one more restriction — protocols with data members can
only be used with `isinstance`, never `issubclass`:

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class Named(Protocol):
    name: str

class User:
    name = "ada"

print(isinstance(User(), Named))        # Output: True
issubclass(User, Named)
# Output: TypeError: Protocols with non-method members don't support
#         issubclass(). Non-method members: 'name'.
```

`isinstance` can check an attribute's presence on an instance, so data
protocols work there; `issubclass` would have to guess about the class
attribute, so Python refuses instead of guessing. Between the two, the
rule is: **runtime protocol checks are membership tests only.** If you
need the check to mean something stronger — construction-time enforcement
of every method — that is what an abstract base class from chapter 07 is
for.

## 8.4 Protocol, ABC, or duck typing

The same contract, three spellings:

```python
from typing import Protocol
from abc import ABC, abstractmethod

# 1. duck typing: just call the method, fail with AttributeError
def speak_of(thing):
    return thing.speak()

# 2. Protocol: declared, checked at every call site, no runtime link
class Speaker(Protocol):
    def speak(self) -> str: ...

def describe(s: Speaker) -> str:
    return s.speak()

# 3. ABC: declared, enforced at construction, isinstance at runtime
class SpeakerABC(ABC):
    @abstractmethod
    def speak(self) -> str: ...
```

They are not interchangeable, and choosing wrong costs either a late
`AttributeError` or a hierarchy you did not want:

- **Duck typing** when the consumer needs one behavior and a clear
  failure naming the method is a fine outcome. No declaration to maintain,
  no import, works with objects from any library. Chapter 07 §7.4.
- **Protocol** when the contract should be *written down and checked*
  but must not create a relationship: third-party classes qualify without
  editing them, tests pass doubles that never imported your module, and
  `runtime_checkable` still gives you `isinstance` when a dispatch needs
  it. This is the default answer for library authors.
- **ABC** when the check has to fire at construction and the contract
  often ships shared implementation or registration: a half-written
  adapter raises `TypeError` in the test that builds it, and `except
  SerializerError` needs a real class to catch.

The tie-breaker: `Protocol` costs nothing at runtime and everything at
review (the checker is the enforcement); an ABC costs a base class and
buys a runtime gate. When in doubt, write the `Protocol` — it can be
turned into an ABC later without changing a single call site, and the
reverse is not true.

## 8.5 Enum: constants that cannot be mistyped

Strings and ints are the traditional way to encode a small set of legal
values, and they fail silently:

```python
state = "actve"                     # typo, not a spelling error
if state == "active":
    print("running")                # nothing printed, nothing raised
```

The typo is a perfectly valid string, so the comparison is just `False`
and the bug ships. An `Enum` turns the set of values into a namespace of
objects:

```python
from enum import Enum, auto, unique

class Color(Enum):
    RED = auto()
    GREEN = auto()
    BLUE = auto()

print(Color.RED, Color.RED.name, Color.RED.value)       # Output: Color.RED RED 1
print(Color.RED is Color.RED, Color.RED == Color.BLUE)  # Output: True False
print(Color["RED"], Color(1))                           # Output: Color.RED Color.RED
print([c.name for c in Color])                          # Output: ['RED', 'GREEN', 'BLUE']
```

`auto()` assigns the next value for you; `Color.RED` is a singleton, so
identity comparisons work; `Color["RED"]` goes from name to member and
`Color(1)` from value to member (raising `ValueError` for anything not on
the list — that refusal is the feature). Members are iterable in
definition order, which makes config files and UI dropdowns a `for` loop.
And a typo now fails loudly:

```python
from enum import Enum, auto

class Color(Enum):
    RED = auto()
    GREEN = auto()

print(Color.REDD)
# Output: AttributeError: type object 'Color' has no attribute 'REDD'
```

When the values themselves are strings or ints — API responses, JSON, CLI
flags — subclass the right type so comparison and formatting keep working:

```python
from enum import StrEnum

class Status(StrEnum):
    ACTIVE = "active"
    DONE = "done"

print(Status.ACTIVE == "active")            # Output: True
print(Status.ACTIVE == "done")              # Output: False
print(f"{Status.ACTIVE}", Status.ACTIVE.upper())   # Output: active ACTIVE
```

`StrEnum` (Python 3.11+) compares equal to its value, formats as plain
text in f-strings, and still gives you the namespace: `Status.ACTIVE`
cannot be confused with a random `"actve"`. `IntEnum` does the same for
integers, and `Level.HIGH > 5` works because the values really are ints.
For older versions, `class Status(str, Enum):` is the same idea with
slightly fussier formatting rules.

Two finishing touches. `@unique` refuses duplicate values at class
creation:

```python
from enum import Enum, unique

@unique
class Bad(Enum):
    A = 1
    B = 1
# Output: ValueError: duplicate values found in <enum 'Bad'>: B -> A
```

And at the boundary of the program — reading a JSON file, hitting an
external API — decide deliberately what happens to unknown values:
`Color(value)` raising `ValueError` is a fine way to reject a corrupt
config file at startup, while `Color(value, ...)` with a fallback
tolerates servers that add values before you ship. Enum everything you
control; translate at every edge you do not.

## 8.6 Composition over inheritance, with the receipts

Chapter 07 argued that inheritance is the wrong tool in four situations.
Here they are again as executable receipts, each fixed by making the
object *hold* a collaborator instead of *being* a relative.

**Receipt 1 — subclassing a built-in leaks base-typed results:**

```python
class Stack(list):
    def push(self, x):
        self.append(x)

s = Stack([1])
s.push(2)
print(type(s + [9]).__name__)       # Output: list
print(type(s[:]).__name__)          # Output: list
```

`push` disappears the moment an operation constructs a new sequence.
Composed instead:

```python
class Stack:
    def __init__(self):
        self._items = []

    def push(self, x):
        self._items.append(x)

    def pop(self):
        return self._items.pop()

s = Stack()
s.push(1)
s.push(2)
print(s.pop())                            # Output: 2
print(type(s).__name__)                   # Output: Stack
```

There is no `+` to get wrong, because the composed object never claimed to
be a sequence.

**Receipt 2 — a has-a wearing an is-a costume:**

```python
class EmailSender:
    def send(self, msg):
        return f"email: {msg}"

class SmsSender(EmailSender):
    def send(self, msg):
        return f"sms: {msg}"

class Notifier:
    def __init__(self, sender):
        self._sender = sender

    def notify(self, msg):
        return self._sender.send(msg)

print(Notifier(EmailSender()).notify("hi"))   # Output: email: hi
print(Notifier(SmsSender()).notify("hi"))     # Output: sms: hi
```

The inheritance version — `SmsSender(EmailSender)` — claims SMS *is an*
email, so every email-only method and field rides along into the SMS
class, and a change to `EmailSender.__init__` silently reshapes it. The
composed version states the real relationship in the constructor:
`Notifier` has a sender, and the sender is a slot that accepts anything
with `send`. Chapter 07's test applies: *you cannot say "an SMS is an
email" with a straight face*.

**Receipt 3 — the fragile base class problem.** A subclass depends on
its base's documented methods *and* everything it touches by accident: a
`_helper` rename, a changed call order, a new check in the base's
`__init__`. Composition has one surface to depend on — the methods you
call — because that is all the collaborator exposes. When the collaborator
is behind a `Protocol`, the checker enforces exactly that surface and
nothing more.

**Receipt 4 — testing.** The composed `Notifier` takes its sender as an
argument, so a test injects a double in one line and asserts on what was
sent:

```python
class Notifier:
    def __init__(self, sender):
        self._sender = sender

    def notify(self, msg):
        return self._sender.send(msg)

class FakeSender:
    def __init__(self):
        self.sent = []

    def send(self, msg):
        self.sent.append(msg)

fake = FakeSender()
Notifier(fake).notify("hi")
print(fake.sent)                   # Output: ['hi']
```

The inheritance version needs a mock subclassed from `EmailSender`, which
drags the real implementation into the test and couples the test to its
hierarchy. This is the receipt that usually decides the argument in real
projects: **composition makes the object graph visible in the
constructor**, and what is visible is what you can swap, fake and reason
about.

None of this makes inheritance illegal. When §7.6's substitution rule
holds — a `Dog` really is an `Animal`, overrides widen rather than narrow
— inheritance buys you `super()`, the MRO and shared implementation for
free. The rule stays: subclass for *is-a* and shared code, compose for
*has-a* and everything else.

## 8.7 Protocols and composition together

The two halves of this chapter meet in one pattern: a `Protocol` names the
slot, composition fills it.

```python
from typing import Protocol

class Storage(Protocol):
    def put(self, key: str, value: str) -> None: ...
    def get(self, key: str) -> str | None: ...

class MemoryStorage:
    def __init__(self):
        self._data = {}

    def put(self, key, value):
        self._data[key] = value

    def get(self, key):
        return self._data.get(key)

class Cache:
    def __init__(self, storage: Storage):
        self._storage = storage

    def set(self, key, value):
        self._storage.put(key, value)

    def get(self, key):
        return self._storage.get(key)

cache = Cache(MemoryStorage())
cache.set("a", "1")
print(cache.get("a"), cache.get("missing"))    # Output: 1 None
```

Read what each piece contributed. The `Protocol` documents the slot and
lets a checker verify that `MemoryStorage` — or a `FileStorage` you write
next month, or a fake in a test — really fits, with no import between the
two. Composition supplies the swap: `Cache(MemoryStorage())` in a script,
`Cache(FileStorage(...))` in production, `Cache(FakeStorage())` in a test,
same three lines of `Cache` code each time. And nothing at runtime cares:
no registration, no base class, no `isinstance`.

The failure mode to watch for is a protocol that grows into a class. If
you find yourself adding state or an `__init__` to the `Protocol`, the
slot wants an abstract class or a plain base instead — protocols describe
*behavior*, and behavior with state is a component, which is composition's
business, not the type system's.

## Where this shows up in real projects

1. **Framework and library boundaries** — anything accepting a
   file-like, iterable or context-manageable object is written against a
   protocol: `open()` wants something with `read`, `for` wants `__iter__`,
   `with` wants `__enter__`/`__exit__` (chapter 09). Your classes qualify
   structurally, without being told to.
2. **Plugin systems** — a `Protocol` with the three methods a plugin
   must provide, checked by the type checker on every implementation, plus
   `runtime_checkable` for the registry that decides which loaded object
   to call.
3. **Strategy injection** — sorting keys, pricing rules, renderers and
   formatters passed into the object that uses them, exactly as
   `Notifier(sender)` does here: the algorithm becomes an argument
   instead of a subclass.
4. **Test doubles** — fakes with the right methods and no shared
   ancestor, accepted by every function signature that names the protocol.
5. **Value vocabularies** — statuses, roles, HTTP methods, error codes
   and environment names as `Enum`/`StrEnum`, so a typo is an
   `AttributeError` at development time instead of a silent `False` in
   production.

## Common mistakes

- **Treating a protocol annotation as a runtime guard.** `describe(42)`
  runs until `AttributeError` — annotations are never enforced at
  runtime. Fix: rely on the checker (mypy/pyright in CI), or add
  `runtime_checkable` plus `isinstance` where the runtime really needs to
  decide.
- **Expecting default protocol bodies to run.** `Dog().describe()` raises
  `AttributeError` because structural matches don't inherit from the
  protocol. Fix: put shared behavior in a mixin or a function; keep
  protocol bodies for documentation and explicit sub-protocols.
- **Believing `runtime_checkable` checks signatures.** `isinstance` says
  `True` for `close(self, mandatory)` — presence only. Fix: never use the
  runtime protocol check where argument shape matters; that is the
  checker's job (or an ABC's, if it must fail at construction).
- **`issubclass` on a data protocol.** Raises `TypeError: Protocols with
  non-method members don't support issubclass()`. Fix: use `isinstance`
  for data protocols, or make the member a method.
- **Using `Enum` but comparing raw values anyway.** `if status ==
  "active"` next to `Status.ACTIVE` defeats the point and reintroduces the
  typo bug. Fix: compare members everywhere inside the program; convert at
  the boundary with `Status(value)`.
- **Forgetting that unknown wire values raise.** `Color("purple")` raises
  `ValueError`, which is right for config validation and wrong if an
  external service adds values. Fix: decide the policy per boundary —
  reject with context, or fall back explicitly.
- **`class SmsSender(EmailSender)` for code reuse.** The is-a claim drags
  email's state into SMS and couples both to the base's edits. Fix:
  compose the shared piece (`Notifier(sender)`) and share a function or
  mixin for shared code only.
- **Subclassing `list`/`dict` for convenience.** `+` and slicing return
  the base type and drop your methods (receipt 1). Fix: hold a list as an
  attribute, expose the handful of operations you mean to offer.
- **A protocol that grows state.** State and `__init__` in a `Protocol`
  mean you are designing a component. Fix: a concrete class, an ABC, or
  composition — pick one and stop bending the protocol.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **Structural match.** Run §8.1's `Speaker`/`Dog`/`Robot`, then pass
   `describe` an object with a *wrong* signature (`def speak(self, n)`)
   and one with a typo (`def spiek(self)`). Add a third class from an
   unrelated hierarchy that satisfies the protocol.
   **Observe:** `>> woof` and `>> beep` with `Speaker in Dog.__bases__`
   printing `False`; the checker flags both broken classes while the
   runtime happily accepts them until the call — proof that the contract
   lives in the checker, not the interpreter.
2. **Protocols at runtime.** Run §8.1's `Speaker()`, `describe(42)` and
   `Dog().describe()` examples; then add `@runtime_checkable` to
   `Speaker` and try `isinstance(Dog(), Speaker)`.
   **Observe:** `TypeError: Protocols cannot be instantiated`,
   `AttributeError: 'int' object has no attribute 'speak'`, and
   `AttributeError: 'Dog' object has no attribute 'describe'` — then
   `True` from the decorated `isinstance`, presence only.
3. **Checker versus `isinstance`.** Write §8.3's `Closeable`, `File` and
   `Bad`; run the three `isinstance` lines, then `issubclass(File,
   Closeable)` and the data-protocol `issubclass(User, Named)` from §8.3.
   **Observe:** `True`, `False`, `True` — signatures never checked — then
   `issubclass` succeeding for method-only protocols and refusing with
   `TypeError: Protocols with non-method members don't support
   issubclass(). Non-method members: 'name'.`
4. **Enum lookups.** Run §8.5's `Color`, then try `Color(4)`,
   `Color["redd"]`, `list(Color)`, `sorted(Color, key=lambda c: c.value)`
   and a `Status` value read from a fake JSON response.
   **Observe:** `Color(4)` and `Color["redd"]` raise `ValueError` and
   `KeyError` naming the bad value, iteration yields members in
   definition order, and `Status("done") == Status.DONE` is `True` while
   `Status("nope")` refuses at the boundary.
5. **Break the receipts.** Run §8.6's `Stack(list)` and the composed
   `Stack`, then try `s.append(9)` and `s.pop()` on the composed version
   and `Notifier(42).notify("hi")`.
   **Observe:** `list` from `+` and slicing on the subclass, `pop`
   returning `2` from the composed one, and `42` failing with
   `AttributeError: 'int' object has no attribute 'send'` — the composed
   slot rejects a wrong collaborator at the first call.
6. **Swap the collaborator.** Run §8.6's `FakeSender` test, then write a
   second sender (`LogSender`) and a `Cache` from §8.7 backed by a dict
   you inspect directly; assert `cache._storage` never leaks into
   `Notifier`.
   **Observe:** `['hi']` from the fake with no mock framework involved,
   `1 None` from the cache, and every variant assembled by passing a
   different object — the object graph visible in one constructor line.
7. **Three spellings, one contract.** Take §8.4's `speak_of`, `describe`
   and `SpeakerABC`; run all three against `Dog`, then against an object
   missing `speak`, and instantiate `SpeakerABC` directly.
   **Observe:** duck typing and the protocol both work until the missing
   method raises `AttributeError` at the call, while the ABC refuses at
   construction with `TypeError: Can't instantiate abstract class
   SpeakerABC without an implementation for abstract method 'speak'`.

That loop — write the contract, run it, watch it fail — is chapter 01's
feedback cycle pointed at interfaces: the checker catches shape,
`isinstance` catches presence, and runtime catches the rest.

## Questions

1. Define structural typing in one sentence and contrast it with
   chapter 07's nominal `isinstance`. In §8.1, what does `Speaker in
   Dog.__bases__` print and why is that the whole point?
2. What happens when you instantiate a `Protocol`, and what happens when
   you pass `42` to a function annotated with it? Explain why the two
   failures are different, and what that says about where a protocol's
   contract is actually enforced.
3. Why can a protocol contain a method with a real body while `Dog` still
   gets `AttributeError` calling it? When is a default body in a protocol
   legitimate, and where should shared runtime behavior live instead?
4. State the exact guarantees of `runtime_checkable`: what `isinstance`
   tests, what it does not test, what `issubclass` refuses, and the error
   text for a protocol without the decorator.
5. Compare `Protocol`, ABC and plain duck typing for one contract: what
   does each cost, what does each buy, and what is the tie-breaker rule
   when both would work?
6. Walk §8.5: what do `Color.RED.name`, `Color(1)` and `Color["RED"]`
   return, what do they raise for bad input, and how does `StrEnum` fix
   the `"actve"` typo problem at a JSON boundary?
7. List the four receipts for composition over inheritance from §8.6, one
   line of output each, and explain why the `FakeSender` test is the one
   that usually decides the argument.
8. Using §8.7, explain what the `Protocol` contributes, what composition
   contributes, and what warning sign tells you the protocol is turning
   into a class.

## Answers

1. Structural typing decides compatibility from an object's shape — the
   methods it has and their signatures — rather than from its class
   hierarchy. Nominal typing (chapter 07's `isinstance`) answers "did this
   class list that base"; structural typing answers "does this object
   supply what the contract names". `Speaker in Dog.__bases__` prints
   `False` because `Dog` never inherited from `Speaker`, yet
   `describe(Dog())` works: the relationship exists only in the contract,
   which is exactly what lets third-party classes qualify without editing
   themselves.

2. `Speaker()` raises `TypeError: Protocols cannot be instantiated` — a
   protocol describes objects, it is not one. `describe(42)` runs fine
   until `AttributeError: 'int' object has no attribute 'speak'`, because
   annotations are never checked at runtime. The first failure is
   deliberate API design (the protocol refuses instances), the second is
   the absence of enforcement: a protocol's contract lives in the type
   checker at the call site, and at runtime only ordinary Python failure
   modes apply.

3. `Dog` does not inherit from `Speaker`, so nothing copies
   `describe` onto it — structural matching means the checker credits the
   class with the protocol's *required* members, not its bodies. Default
   bodies are legitimate as documentation for sub-protocols that do
   inherit the protocol explicitly (`class BinaryResource(Resource,
   Protocol)`). Shared runtime behavior belongs in a mixin, a module
   function or a concrete base class — places where inheritance actually
   runs.

4. `@runtime_checkable` makes `isinstance` work by testing that every
   member of the protocol is present on the instance — nothing else: no
   parameter counts, no return types, no signature compatibility, so
   `Bad.close(self, mandatory)` still passes. `issubclass` is allowed only
   for method-only protocols; a data protocol raises `TypeError:
   Protocols with non-method members don't support issubclass().
   Non-method members: 'name'.` Without the decorator, any check raises
   `TypeError: Instance and class checks can only be used with
   @runtime_checkable protocols`.

5. Duck typing costs nothing and buys zero documentation: the contract is
   whatever the call touches, and failures arrive as `AttributeError` at
   the call. `Protocol` costs an annotation and buys checker enforcement
   at every call site, IDE completion, and optional `isinstance` — with no
   runtime relationship. ABC costs a base class and buys construction-time
   `TypeError`, real `isinstance`/`except` targets, and shared
   implementation. Tie-breaker: write the `Protocol` — converting it to an
   ABC later changes no call sites, while the reverse forces you to edit
   every implementation.

6. `Color.RED.name` is `"RED"`, `Color.RED.value` is `1`,
   `Color(1)` returns `Color.RED`, `Color["RED"]` returns `Color.RED`;
   `Color(4)` raises `ValueError` and `Color["redd"]` raises `KeyError`,
   both naming the bad input. `StrEnum` closes the typo gap at boundaries:
   members compare equal to their string values (`Status.ACTIVE ==
   "active"` is `True`), format as plain text in f-strings, and
   `Status(value)` rejects unknown strings with `ValueError` — so internal
   code compares members (a typo raises `AttributeError`) while the wire
   format stays a normal string.

7. (1) `Stack(list)`: `type(s + [9]).__name__` is `list`, so subclass-only
   methods vanish mid-expression — composed `Stack` exposes only its own
   operations. (2) `SmsSender(EmailSender)` claims a false is-a; composed
   `Notifier(sender)` prints `email: hi` / `sms: hi` from the same slot.
   (3) The fragile base class problem: composition depends only on the
   methods you call, so a base's private rename cannot break you. (4)
   Testing: `Notifier(fake).notify("hi")` leaves `fake.sent == ['hi']`
   with a two-line double, where the inheritance route needs a mock
   subclassed from the real class. The fake decides the argument because
   it converts "is our hierarchy right?" into "does this object behave?"
   — a question a test can answer in one line.

8. The `Protocol` contributes the named slot and its checker-enforced
   contract: `Cache.__init__(storage: Storage)` documents what fits, and
   a checker verifies `MemoryStorage` supplies `put`/`get` without any
   import between them. Composition contributes the runtime relationship —
   `Cache(MemoryStorage())`, `Cache(FileStorage(...))`, `Cache(fake)` are
   three lines that swap implementations, test doubles included. The
   warning sign is state: once the protocol needs `__init__` or instance
   attributes, it describes a component rather than a behavior, and it
   should become a concrete class or an ABC instead.

## What you know now

- A `Protocol` declares structure, not ancestry: any class with matching
  members satisfies it, `Speaker in Dog.__bases__` stays `False`, and the
  protocol itself cannot be instantiated.
- Protocol annotations are enforced by the checker at the call site, never
  by the interpreter — `describe(42)` fails at the first method call, and
  default protocol bodies are not inherited by structural matches.
- `runtime_checkable` gives presence-only `isinstance` (signatures never
  checked), allows data protocols on `isinstance` but not `issubclass`,
  and refuses to run at all without the decorator.
- `Protocol`, ABC and duck typing are three prices for one contract:
  documentation plus checking, construction-time enforcement, or nothing
  but a clear `AttributeError` — with `Protocol` the safe default because
  it converts to the others later.
- `Enum`/`StrEnum` turn a value set into a namespace: typos raise
  `AttributeError`, `Color(1)` and `Color["RED"]` look values up both
  ways, `@unique` rejects duplicates, and unknown wire values are a
  deliberate policy decision at the boundary.
- Composition makes the object graph visible in the constructor: the four
  receipts — base-typed results leaking from `Stack(list)`, false is-a
  claims, fragile base internals and one-line test fakes — all resolve by
  holding a collaborator instead of inheriting one.
- The pattern that combines both chapters: a `Protocol` names the slot,
  composition fills it, and the warning sign is a protocol growing state.

Next: Exceptions and context managers — chapter 09: the hierarchy,
`try`/`except`/`else`/`finally`, custom exceptions, `with`, and the
difference between handling an error and swallowing it.
