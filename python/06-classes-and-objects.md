---
layout: default
title: Classes and objects
parent: Python
nav_order: 6
---

# Classes and objects

A `class` is a factory for objects: it bundles state (attributes) with
behavior (methods) under one name, so the next hundred places in your code
say `account.deposit(50)` instead of repeating the five lines that make it
true. Everything in this chapter follows from two facts you already own —
names are labels on objects ([chapter 02](02-types-and-variables.md) §2.1),
and attribute access is a method call ([chapter 03](03-operators-and-expressions.md)
§3.5) — plus the one piece of syntax Python adds: the first parameter of a
method is the object itself.

This chapter builds the whole ladder: `class`/`__init__`/`self` and where
attributes actually live, the dunder methods that give an object its
printable and comparable identity, properties for attributes that compute
themselves, dataclasses for the record types you would otherwise type by
hand, `__slots__` for when the instance dict is the problem, and finally
what it takes to build a class that stays immutable. Keep `scratch.py` open —
outputs are in the comments, and the errors matter as much as the prints.

## 6.1 `class`, `__init__`, and `self`

A class definition creates the factory; calling it creates an object (an
*instance*); `__init__` is the method that runs on every new instance to
install its state:

```python
class Account:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance

    def deposit(self, amount):
        self.balance += amount
        return self.balance

a = Account("ada", 100)
print(a.deposit(50))                     # Output: 150
print(a.owner)                           # Output: ada
print(Account.deposit(a, 25))            # Output: 175 — the call behind a.deposit(25)
```

Read `self.owner = owner` as "stick the name `owner` on the object I was
handed". `self` is a **convention, not a keyword** — the rule is that the
first parameter of a method is the instance the method was called on, and
Python passes it automatically: `a.deposit(50)` is exactly
`Account.deposit(a, 50)`, which is what the third line spells out. Rename
`self` to `me` and everything still works; every Python programmer reads
`self`, so the convention is the point.

`__init__` is not the constructor — it *initializes* an object Python has
already allocated. You rarely need `__new__`, and a class with no `__init__`
still works, handing you an empty instance you fill by assignment. The
default argument trap from
[chapter 02](02-types-and-variables.md) §2.6 applies unchanged: a default
like `tags=[]` in `__init__` is one list shared by every instance that omits
it, so `field(default_factory=list)` (§6.5) or `if tags is None: tags = []`
is the fix.

One line worth memorizing: **methods are functions stored on the class, and
instances find them by lookup.** `a.deposit` is not a copy — it is a *bound
method*, an object pairing the function with `a` so the call needs no
explicit `self`:

```python
class Greeter:
    def hello(self):
        return f"hi from {id(self) & 0xffff:x}"

g = Greeter()
print(callable(g.hello))                 # Output: True
print(g.hello.__func__ is Greeter.hello)  # Output: True — the bound method wraps the class's function
print(Greeter.hello(g) == g.hello())      # Output: True — same function, same receiver
print(Greeter.hello)                     # Output: <function Greeter.hello at 0x...>
```

## 6.2 Where attributes live: instance dict, class attributes

Every instance keeps its own attributes in a dict, reachable as
`obj.__dict__`; the class keeps its own namespace, which instances fall back
to. That lookup order — instance first, then class, then bases — is the
whole model:

```python
class Widget:
    kind = "generic"                     # a CLASS attribute: shared by all instances

    def __init__(self, name):
        self.name = name                 # INSTANCE attributes: one per object

w = Widget("gizmo")
print(w.name, w.kind)                    # Output: gizmo generic
print(w.__dict__)                        # Output: {'name': 'gizmo'}
print(Widget.kind)                       # Output: generic
w.kind = "custom"                        # this creates an INSTANCE attribute…
print(w.kind, Widget.kind)               # Output: custom generic — …shadowing the class one
del w.kind
print(w.kind)                            # Output: generic — the class value shows through again
print(Widget.name)
# Output: AttributeError: type object 'Widget' has no attribute 'name'
```

`w.kind = "custom"` does not touch the class; it puts `kind` in the
instance's dict where it now wins the lookup, and `del w.kind` removes the
shadow. Class attributes are how you share constants and defaults cheaply —
and how the classic shared-state bug gets in, because chapter 02 §2.6's
"defaults are bound once" rule applies to class bodies too:

```python
class Player:
    inventory = []                       # ONE list, shared by every Player

    def take(self, item):
        self.inventory.append(item)

p1, p2 = Player(), Player()
p1.take("sword")
print(p1.inventory)                      # Output: ['sword']
print(p2.inventory)                      # Output: ['sword'] — p2 found the same list
```

The fix is the same as the function default: put the mutable state in
`__init__` (`self.inventory = []`) so each instance gets its own. Rule of
thumb: class attributes for immutable shared things (`kind`, constants,
counter of live instances), instance attributes for anything mutable.

## 6.3 The dunder tour: `__repr__`, `__eq__`, `__hash__`

Without dunders, `print(account)` gives
`<Account object at 0x7f...>` — useless in a log line and useless in a
list. Chapter 03 §3.5 introduced these as "operators are method calls";
here is the working set for a value-ish class:

```python
class Money:
    def __init__(self, cents):
        self.cents = cents

    def __repr__(self):
        return f"Money({self.cents})"

    def __str__(self):
        return f"${self.cents / 100:.2f}"

    def __eq__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        return self.cents == other.cents

m = Money(150)
print(repr(m))                           # Output: Money(150) — unambiguous, re-creatable
print(str(m))                            # Output: $1.50 — human-facing
print([Money(150), Money(200)])          # Output: [Money(150), Money(200)] — repr, not str
print(m == Money(150), m == Money(99))   # Output: True False
print(m == 150)                          # Output: False — not a TypeError
```

Three rules. `__repr__` is for developers and containers (a list of objects
uses each element's `__repr__`); `__str__` is for display and falls back to
`__repr__`, so defining only `__repr__` is enough for a debugging-friendly
class. Returning `NotImplemented` — the singleton, not an exception — lets
Python decide the answer (`m == 150` becomes `False` instead of a crash),
exactly as chapter 03 described for operators.

Now the trap this chapter owns, because chapter 05 §5.7 promised it:

```python
class Tag:
    def __init__(self, name):
        self.name = name

    def __eq__(self, other):
        return isinstance(other, Tag) and self.name == other.name

t1, t2 = Tag("x"), Tag("x")
print(t1 == t2)                          # Output: True
print(hash(t1) == hash(t2))              # Output: TypeError: unhashable type: 'Tag'
```

Defining `__eq__` without `__hash__` **sets `__hash__` to `None`** on the
class: Python refuses to guess a hash consistent with your equality, and an
object with `__hash__ = None` cannot go in a set or a dict key — chapter 05's
line, enforced by the language. Restore it when equal objects should hash
equal:

```python
class Tag:
    def __init__(self, name):
        self.name = name

    def __eq__(self, other):
        return isinstance(other, Tag) and self.name == other.name

    def __hash__(self):
        return hash(self.name)

t1, t2 = Tag("x"), Tag("x")
print(len({t1, t2}))                     # Output: 1 — equal objects, one slot
print(len({Tag("x"), Tag("y")}))         # Output: 2
```

The contract: **equal objects must have equal hashes** (unequal hashes are
allowed but wasteful — they land in different buckets). Supply `__hash__ =`
the class attribute if you want equality without hashability, and give
ordering (`__lt__`) plus `functools.total_ordering` when you need `<`, `<=`,
`>`, `>=` derived from one — chapter 03 already showed that pairing.

## 6.4 Properties: attributes that compute themselves

A property is an attribute whose getter (and optionally setter) is a method.
It exists so callers write `temp.celsius` while you keep validation and
conversion behind it — and so you can change the storage later without
touching a single call site:

```python
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius

    @property
    def fahrenheit(self):
        return self.celsius * 9 / 5 + 32

    @property
    def celsius(self):
        return self._celsius

    @celsius.setter
    def celsius(self, value):
        if value < -273.15:
            raise ValueError("below absolute zero")
        self._celsius = value

t = Temperature(100)
print(t.fahrenheit)                      # Output: 212.0
t.celsius = 0
print(t.fahrenheit)                      # Output: 32.0
print(t.celsius)                         # Output: 0 — the stored value behind the door
t.celsius = -300
# Output: ValueError: below absolute zero
```

`@property` turns a method into a zero-argument attribute; `@name.setter`
registers the write half. Note the pattern: the *stored* value lives under a
private-ish name (`_celsius`) and the public name is the validated door —
and `__init__` goes through the door, so an instance cannot be built in an
invalid state either.

Reach for a property in three cases: the value is **computed** from other
attributes (`fahrenheit`), the value needs **validation on write** (the
setter above), or you are **refactoring** a plain attribute and want no
call-site churn. Do not wrap every attribute in one "just in case" — a
property that does nothing but `return self._x` is ceremony, and it costs a
function call per access. When validation is the only reason, consider a
dataclass with `__post_init__` (§6.5) instead.

## 6.5 Dataclasses: the record class, generated

Most classes are records: fields, an initializer, `__repr__`, `__eq__`,
maybe ordering. `@dataclass` writes all of it from the annotations you
already typed:

```python
from dataclasses import dataclass, field

@dataclass
class Point:
    x: float
    y: float

p = Point(3, 4)
print(p)                                 # Output: Point(x=3, y=4)
print(p == Point(3, 4))                  # Output: True — __eq__ generated from the fields
print(Point(1, 2) < Point(1, 3))
# Output: TypeError: '<' not supported between instances of 'Point' and 'Point'
```

You get `__init__`, `__repr__` and `__eq__` for free; ordering is opt-in
(`order=True`), hashing is off by default for mutable fields. The decorator
reads the annotations — chapter 16's territory — and the defaults follow
PEP 484 rules: a field with a default may not precede one without. Mutable
defaults get the same refusal chapter 02 taught you, at class-definition
time:

```python
from dataclasses import dataclass, field

@dataclass
class Bag:
    name: str
    tags: list = field(default_factory=list)

b = Bag("one")
b.tags.append("t")
print(Bag("two").tags)                   # Output: [] — fresh list per instance

@dataclass
class Bad:
    tags: list = []
# Output: ValueError: mutable default <class 'list'> for field tags is not allowed: use default_factory
```

`field(default_factory=list)` is the dataclass spelling of "evaluate this
per instance". Two more keywords pay for themselves immediately:
`frozen=True` (§6.6) and `slots=True` (§6.7). And when a field needs
logic after construction — parse, normalize, validate — `__post_init__`
runs at the end of the generated `__init__`:

```python
from dataclasses import dataclass

@dataclass
class Username:
    raw: str

    def __post_init__(self):
        cleaned = self.raw.strip().lower()
        if not cleaned.isidentifier():
            raise ValueError(f"bad username: {self.raw!r}")
        self.raw = cleaned

print(Username("  Ada "))                # Output: Username(raw='ada')
Username("has space")
# Output: ValueError: bad username: 'has space'
```

One dataclass can inherit from another: fields merge in definition order,
base first — which is also how `super()` shows up in hand-written classes
(chapter 07). For most records, though, the answer is: annotate, decorate,
stop typing boilerplate.

## 6.6 `__slots__`: when the instance dict is the problem

Normally every instance carries a `__dict__` — a hash table per object, for
attribute storage. It buys dynamic attributes and costs memory per instance
and per attribute lookup. `__slots__` replaces the dict with fixed slots:

```python
class Slotted:
    __slots__ = ("x", "y")

    def __init__(self, x, y):
        self.x = x
        self.y = y

s = Slotted(1, 2)
print(s.x, s.y)                          # Output: 1 2
print(hasattr(s, "__dict__"))            # Output: False
s.z = 3
# Output: AttributeError: 'Slotted' object has no attribute 'z' and no __dict__ for setting new attributes
```

With `__slots__`, unknown attributes are refused instead of silently
created, there is no per-instance dict, and access is marginally faster.
The memory difference is real and measurable:

```python
import sys

class Plain:
    def __init__(self, x):
        self.x = x

class Slots:
    __slots__ = ("x",)
    def __init__(self, x):
        self.x = x

print(sys.getsizeof(Slots(1)) < sys.getsizeof(Plain(1)))  # Output: True
print(sys.getsizeof({}))                  # Output: 64 — the dict a plain instance carries (build-dependent)
```

On this build the slotted object is 8 bytes smaller **and** skips the
64-byte dict — which is nothing for one object and everything for ten
million, which is the decision rule: **reach for `__slots__` when you will
allocate a great many instances of a class you control.** The costs to know
beforehand:

- You cannot add attributes not in the slot list — no monkey-patching, no
  attaching extras, and `@property` on a same-named slot needs care.
- A **subclass** of a slotted class gets a `__dict__` again unless it
  declares `__slots__` too; inheritance and slots compose, they don't
  cancel.
- Classes needing dynamic attributes (anything `setattr`-driven by
  frameworks) must keep their dict.
- Dataclasses do it with one word: `@dataclass(slots=True)` — no manual
  slot list to keep in sync with the fields.

## 6.7 Building a class that stays immutable

Immutability buys everything chapter 05 listed for tuples — safe sharing,
usable as dict keys, no "who changed this" — and you can have it in a class.
Three levels, cheapest first.

**Level 1: `frozen=True`.** The dataclass generates the guard:

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Config:
    host: str
    port: int = 8080

c = Config("localhost")
print(c)                                 # Output: Config(host='localhost', port=8080)
print(hash(c) == hash(Config("localhost")))   # Output: True — frozen dataclasses hash their fields
c.port = 9090
# Output: dataclasses.FrozenInstanceError: cannot assign to field 'port'
```

A frozen dataclass is hashable (its fields must be too), which is chapter
05's line — the record can be a dict key. This is the default answer for
value objects.

**Level 2: guard `__setattr__` by hand.** When the class is not a
dataclass, the hook Python calls on every `obj.attr = value` is
`__setattr__`; refusing it makes the whole object read-only:

```python
class Frozen:
    __slots__ = ("_value",)

    def __init__(self, value):
        object.__setattr__(self, "_value", value)

    @property
    def value(self):
        return self._value

    def __setattr__(self, name, value):
        raise AttributeError("Frozen objects do not change")

    def __delattr__(self, name):
        raise AttributeError("Frozen objects do not change")

f = Frozen(42)
print(f.value)                           # Output: 42
f._value = 0
# Output: AttributeError: Frozen objects do not change
```

Two details make this work instead of explode: `__init__` must bypass its
own guard with `object.__setattr__` (otherwise construction refuses itself),
and the public `value` is a read-only property so there is no door the
guard forgot. Every `obj.x = ...` — including from methods of other classes
— funnels through `__setattr__`, so one method is the whole policy.

**Level 3: tuple underneath.** For a batch of values that never changes,
storing state in a tuple and delegating (`self._data = tuple(data)`) gives
real structural immutability; the guards above are conventions Python lets
you bypass (`object.__setattr__`, direct `__dict__` writes), while tuple
contents simply have no setter to call.

Which to choose: `frozen=True` unless you need custom behavior, hand guards
when you are writing a base class or a non-dataclass, and remember the
honest caveat — Python immutability is enforced against ordinary code, not
against `object.__setattr__`. It is enough to make the *rest* of your
program safe, which is the point.

## Where this shows up in real projects

1. **Domain records everywhere** — `@dataclass` for order lines, config
   blocks, message payloads and test fixtures: the annotation *is* the
   schema, `__eq__` makes assertions read as math, and `frozen=True` turns
   the record into a dict key for caching.
2. **Validation at the boundary** — properties and `__post_init__` rejecting
   bad usernames, negative quantities and out-of-range ports at assignment
   time, so an invalid object never exists to be passed three functions
   downstream.
3. **Library-facing classes** — `__repr__` on every class you publish, so a
   debugger or a failing test shows `Money(150)` instead of an address;
   `__eq__` so tests compare values, `NotImplemented` so foreign types fall
   back cleanly.
4. **High-volume internals** — `__slots__` on particle/state/node classes in
   simulations, parsers and game engines where millions of instances turn
   a per-object dict into gigabytes, and unknown-attribute typos become
   immediate `AttributeError`s.
5. **Shared state done right** — instance attributes in `__init__` instead
   of class attributes, counters on the class itself
   (`Player.live += 1`), and immutable configuration shared across threads
   with no locking.

## Common mistakes

- **Forgetting `self` in a method definition.** `def deposit(amount):` then
  `a.deposit(50)` raises `TypeError: deposit() takes 1 positional argument
  but 2 were given` — the instance was passed and had nowhere to go. Fix:
  `def deposit(self, amount):`, call it as a method, not as
  `Account.deposit(amount)`.
- **`self.x = x` shadowing a class attribute of the same name** (or the
  reverse: expecting the class attribute to update for everyone). Instance
  and class namespaces are separate dicts; `w.kind = "custom"` only writes
  to the instance. Decide deliberately where each attribute lives (§6.2).
- **Mutable class attribute shared by all instances.** `class P:
  inventory = []` means every instance appends to one list. Symptom: state
  "leaking" between objects. Fix: `self.inventory = []` in `__init__`.
- **`__eq__` defined, hash gone.** The class silently becomes unhashable —
  `TypeError: unhashable type` the first time you put one in a set or use it
  as a key. Fix: define `__hash__` (equal → equal hash), or accept
  `__hash__ = None` deliberately.
- **A property that only wraps a private field for no reason.** It costs a
  call per access and screams "logic here" where there is none. Fix: plain
  attribute until there is validation or computation to hide.
- **Mutable default in a dataclass field.** `tags: list = []` fails at class
  definition with `ValueError: mutable default ... use default_factory`.
  Fix: `field(default_factory=list)` — chapter 02's trap, caught earlier.
- **`__slots__` added but subclasses still bloat — or attributes refused.**
  Subclasses need their own `__slots__`, and slot lists forbid dynamic
  attributes. Symptom: `AttributeError: ... no attribute 'z' and no
  __dict__` in code that used to work. Fix: slots on every class in the
  chain, or drop them where `setattr` is expected.
- **Hand-rolled immutability that blocks construction.** `__setattr__`
  raising unconditionally makes `__init__` raise too. Fix:
  `object.__setattr__(self, ...)` inside `__init__`, public read-only
  property, guard only after construction.
- **Comparing objects without `__eq__`.** You get identity comparison, so
  two equal-looking instances test unequal and tests pass for the wrong
  reason. Fix: `@dataclass` (generated `__eq__`) or an explicit `__eq__`
  returning `NotImplemented` for foreign types.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **The call behind the dot.** Run §6.1's `Account`, then call
   `Account.deposit(a, 25)` directly, delete `self` from `deposit` and call
   `a.deposit(10)`, and print `a.deposit` itself.
   **Observe:** `175` from the explicit call — proof that `a.deposit(50)`
   is `Account.deposit(a, 50)`; without `self` the call raises
   `TypeError: deposit() takes 1 positional argument but 2 were given`; and
   the bound method prints as
   `<bound method Account.deposit of <__main__.Account object at 0x...>>`.
2. **Where attributes live.** Run §6.2's `Widget`, then `w.__dict__`,
   `Widget.__dict__.keys()`, assign `Widget.kind = "x"` and read it from
   both sides; then build the `Player` trap with two instances.
   **Observe:** the instance dict holds only `{'name': 'gizmo'}`, the class
   dict holds `kind` and the methods, and both players report the same
   `['sword']` — one list, found through the class.
3. **The dunder set.** Build `Money` from §6.3, print `repr`, `str`, put two
   equal ones in a set before and after adding `__hash__`, and try
   `m == 150` and `m < Money(99)`.
   **Observe:** `[Money(150), Money(200)]` from `repr`, `True False` for
   equality (no crash), `TypeError: unhashable type: 'Tag'` before
   `__hash__` — then `len({t1, t2})` is `1` after it — and `TypeError` on
   `<` until you add `__lt__`.
4. **Property lab.** Run §6.4's `Temperature`: set `t.celsius = -300` and
   catch it, print `t.fahrenheit` after a valid write, then add a
   `fahrenheit` **setter** that writes back through `self.celsius`.
   **Observe:** the invalid write leaves `t.celsius` at `0`, `212.0` and
   `32.0` track the stored value, and the new setter makes
   `t.fahrenheit = 212` land as `t.celsius == 100.0`.
5. **Dataclass day one.** Generate `Point`, compare two equal points, watch
   `<` fail, fix `Bad` with `field(default_factory=list)`, and run the
   `Username` validation on `"  Ada "` and `"has space"`.
   **Observe:** `Point(x=3, y=4)` and `True` for equality, `TypeError` on
   `<` until `order=True`, `ValueError: mutable default ...` at definition,
   `Username(raw='ada')`, and `ValueError: bad username: 'has space'`.
6. **Slots against dict.** Build `Slotted`, print `hasattr(s, "__dict__")`,
   assign an unknown attribute, then run the `sys.getsizeof` comparison and
   time 100_000 constructions of each class.
   **Observe:** `False` for the dict, `AttributeError: ... no attribute 'z'
   and no __dict__`, the slotted instance measuring smaller, and slotted
   instances constructing slightly faster.
7. **Make it immutable.** Run §6.7's frozen `Config` and hand-guarded
   `Frozen`, try `object.__setattr__(c, "port", 1)` as well, and use the
   frozen config as a dict key.
   **Observe:** `FrozenInstanceError` on ordinary assignment, the
   `object.__setattr__` bypass succeeding (the honest caveat), and
   `hash(c)` working so `{c: "active"}` is a legal dict.

That loop — edit, run, read the error — is chapter 01's feedback cycle
pointed at the data model: every dunder you trigger is Python telling you
which method it looked for.

## Questions

1. What are `class`, `__init__` and `self`, in that order? Show that
   `a.deposit(50)` and `Account.deposit(a, 50)` are the same call, say what
   `a.deposit` is when you are not calling it, and explain why a mutable
   default in `__init__` is still the chapter 02 trap.
2. Describe the attribute lookup order — instance `__dict__`, then class,
   then bases — and what it does for `w.kind = "custom"` followed by
   `del w.kind`. Why does `class Player: inventory = []` share state, and
   where should that list live instead?
3. What do `__repr__` and `__str__` each serve, and which one does a list
   of objects use? Why does `m == 150` return `False` rather than raise,
   and what is the contract between `__eq__` and `__hash__`?
4. What is a property, and when is it the right tool versus a plain method
   or a plain attribute? Walk the `Temperature` example: where does the
   stored value live, why does `__init__` assign through the setter, and
   what happens to `t.celsius = -300`?
5. What does `@dataclass` generate, what does it refuse to generate by
   default (ordering, hashing), and how do `field(default_factory=...)`,
   `frozen=True` and `__post_init__` each address one problem you have met
   earlier in the book?
6. What does `__slots__` physically replace, what three costs does it
   charge, and what is the decision rule for using it? Why does a subclass
   of a slotted class grow a `__dict__` again?
7. Give the three levels of class immutability from §6.7 and the
   construction detail each requires. Why can hand-rolled immutability be
   bypassed, and when is `frozen=True` the better answer?

## Answers

1. `class` defines the factory and its namespace; `__init__` is the method
   run on each freshly allocated instance to install its attributes; `self`
   is the conventional name for the first parameter, which receives the
   instance. `a.deposit(50)` is `Account.deposit(a, 50)` — Python passes
   the receiver automatically, which is why the explicit call returns the
   same `175`. Between calls, `a.deposit` is a *bound method*: an object
   pairing the function with `a`, callable with no `self` argument (and
   `callable(...)` says `True`). A mutable default in `__init__`
   (`tags=[]`) is evaluated once at `def` time and shared by every
   instance that omits it — chapter 02 §2.6, fixed by `None` plus a check
   or `field(default_factory=list)`.

2. Attribute access looks in the instance `__dict__` first, then the class
   (and its bases). `w.kind = "custom"` writes into the instance dict, so
   it wins the lookup and `Widget.kind` still answers `"generic"`; `del
   w.kind` removes the shadow and the class value shows through again.
   `class Player: inventory = []` executes the class body once, creating
   one list that every instance finds through the class — both players
   report `['sword']`. Mutable per-instance state belongs in `__init__`
   (`self.inventory = []`); class attributes are for immutable shared
   values and true class-level counters.

3. `__repr__` is the unambiguous, developer-facing form — ideally an
   expression that recreates the object — and it is what containers and
   tracebacks print (`[Money(150), Money(200)]`); `__str__` is the
   human-facing display (`$1.50`) and falls back to `__repr__`, so defining
   only `__repr__` covers both. `m == 150` returns `False` because `__eq__`
   returns the `NotImplemented` singleton for foreign types, handing the
   question back to Python, which falls back to identity. The contract:
   `a == b` implies `hash(a) == hash(b)`; defining `__eq__` sets `__hash__`
   to `None` because Python will not guess, making the class unhashable
   until you define `__hash__` (typically `hash(self.name)`).

4. A property turns a method into an attribute-shaped interface: `@property`
   is the getter, `@name.setter` the writer. Right tool when the value is
   computed (`fahrenheit`), validated on write (the `celsius` setter), or
   being refactored without call-site churn — not for a bare
   `return self._x`, which is ceremony plus a call per access. In
   `Temperature` the stored value lives in `self._celsius`; `__init__`
   assigns through `self.celsius = ...` so construction is validated too;
   `t.celsius = -300` raises `ValueError` from the setter and the previous
   value (`0`) survives.

5. From the annotations, `@dataclass` generates `__init__`, `__repr__` and
   `__eq__`; ordering (`<` etc.) needs `order=True` and is off by default —
   `Point(1, 2) < Point(1, 3)` raises `TypeError` until then — and hashing
   is off for mutable fields. `field(default_factory=list)` replaces a
   mutable literal default, which the decorator refuses with
   `ValueError: mutable default ... use default_factory` (chapter 02's
   trap, caught at class definition). `frozen=True` adds the immutability
   guard plus a generated `__hash__` (chapter 05's line). `__post_init__`
   runs after the generated `__init__` to parse, normalize or validate —
   `Username("  Ada ")` becomes `ada`, a bad name raises `ValueError`.

6. `__slots__` replaces the per-instance `__dict__` with fixed slots named
   in the declaration: no dict (`hasattr(s, "__dict__")` is `False`),
   unknown attributes raise `AttributeError` instead of being created, and
   lookup/memcpy is marginally faster — `sys.getsizeof` shows the slotted
   instance smaller and the dict it skips, 64 bytes empty on this build.
   Costs: no dynamic attributes; every
   subclass must declare its own `__slots__` or it gets a dict back; and
   anything driven by framework `setattr` needs the dict. Rule of thumb:
   use slots when you control the class and will allocate very many
   instances; dataclasses get it with `slots=True` so the list cannot drift
   from the fields.

7. Level 1: `@dataclass(frozen=True)` — generated guard, `__init__` needs
   no work, `FrozenInstanceError` on assignment, hashable for dict keys.
   Level 2: hand-written `__setattr__`/`__delattr__` raising
   `AttributeError` — but `__init__` must construct through
   `object.__setattr__(self, ...)` or the guard blocks construction itself,
   and the public surface becomes a read-only property. Level 3: store
   state in a tuple (`self._data = tuple(data)`) — structural, no setter
   exists to call. Hand-rolled guards are conventions: `object.__setattr__`
   and friends bypass them, which is why `frozen=True` is the default
   answer for ordinary value objects — it enforces the same policy in one
   line and documents intent.

## What you know now

- `class` makes a factory, `__init__` installs state on each instance, and
  `self` is the convention naming the first parameter — `a.m(x)` is
  `Class.m(a, x)`, and `a.m` between calls is a bound method.
- Attributes live in two dicts with a fixed order — instance first, then
  class — so instance assignment shadows class values, `del` reveals them
  again, and a mutable class attribute is one object shared by everyone;
  per-instance mutables belong in `__init__`.
- `__repr__` serves containers and developers, `__str__` serves humans and
  falls back to `__repr__`; `NotImplemented` makes foreign-type comparisons
  answer rather than crash; defining `__eq__` clears `__hash__`, so equal
  objects need an explicit `__hash__` to stay on chapter 05's hashable
  side.
- Properties are attributes with method-backed getter/setter — use them
  for computed values, validated writes and refactors; keep the stored
  value private and route `__init__` through the door.
- `@dataclass` generates `__init__`/`__repr__`/`__eq__` from annotations,
  refuses mutable defaults (use `field(default_factory=...)`), and adds
  `frozen=True`, `order=True`, `slots=True` and `__post_init__` for
  hashing, ordering, memory and validation.
- `__slots__` swaps the instance dict for fixed slots: no dynamic
  attributes, no per-instance dict (a measurable per-object saving),
  subclasses need their own slots,
  and it pays off only at high instance counts.
- Immutability in a class has three levels — `frozen=True`, a guarded
  `__setattr__` (with `object.__setattr__` during construction), or a tuple
  underneath — and the guards are conventions against ordinary code, which
  is exactly enough to keep the rest of your program honest.

Next: Inheritance and polymorphism — chapter 07: `super()`, the MRO, duck
typing, abstract base classes, and when subclassing is the wrong tool.
