---
layout: default
title: Inheritance and polymorphism
parent: Python
nav_order: 7
---

# Inheritance and polymorphism

Inheritance is two promises at once: *the subclass gets the base's
attributes and methods*, and *the subclass can stand in for the base*.
Python keeps the first promise mechanically — look the name up, not found
on the instance, walk the bases — and leaves the second one entirely to
you, which is why most inheritance bugs are design bugs wearing a
`TypeError` costume. The machinery is small: `class D(B)`, `super()`, and
an ordering algorithm that decides where a method comes from when several
parents claim it.

This chapter walks that machinery in the order you meet it: what
subclassing actually gives you, why `super()` is not "call my parent", how
the MRO resolves a diamond, duck typing as the alternative to ancestry,
abstract base classes for when you want a contract, the substitution rule
that keeps overrides honest — and the last section argues that subclassing
is frequently the wrong tool, with the receipts. Keep `scratch.py` open;
outputs are in the comments, and the two-line tracebacks are the point.

## 7.1 What subclassing gives you

`class Dog(Animal):` creates a class whose attribute lookup falls back to
`Animal`: methods you did not write, `__init__` you did not write, class
attributes included. An override replaces one name and keeps the rest:

```python
class Animal:
    def __init__(self, name):
        self.name = name

    def speak(self):
        return "..."

class Dog(Animal):
    def speak(self):
        return f"{self.name} says woof"

d = Dog("rex")
print(d.speak())                         # Output: rex says woof
print(d.name)                            # Output: rex — inherited __init__
print(isinstance(d, Dog), isinstance(d, Animal))   # Output: True True
print(isinstance(Animal("a"), Dog))      # Output: False — the reverse never holds
```

`Dog` redefines only `speak`; `__init__` came from `Animal`, so `Dog("rex")`
works with no constructor of its own. `isinstance(d, Animal)` is the
inheritance test Python uses for `except` clauses, `super()` and ABCs — and
it is *nominal*: it answers "did this class list that base", not "can this
object do the base's jobs". Chapter 02's duck typing is the other answer,
and §7.4 keeps score.

The method you did **not** override still resolves through the class, not
through a copy: `Dog.speak` is found by looking at `Dog` and missing, then
`Animal` and hitting. That lookup is the whole inheritance mechanism —
there is no code generation, no copying of bodies — which also means a
change to `Animal` shows up in `Dog` on the next call, for better or worse.

Two consequences worth internalizing now. First, everything chapter 02
said about mutable class attributes applies across the hierarchy: one
`inventory = []` on the base is one list shared by *every* subclass
instance. Second, `super()` — the subject of the next section — is not
involved in plain inheritance at all; you only need it when you explicitly
want the base's version of a name you are overriding.

## 7.2 `super()`: not "call my parent"

The obvious way to extend an overridden method is to name the base
directly:

```python
class Base:
    def __init__(self, x):
        self.x = x
        print("Base", x)

class Derived(Base):
    def __init__(self, x, y):
        Base.__init__(self, x)           # works — until the hierarchy changes
        self.y = y
        print("Derived", y)

d = Derived(1, 2)
print(d.x, d.y)                          # Output: Base 1
                                         #         Derived 2
                                         #         1 2
```

It works here and is still wrong as a habit, because `Base.__init__(self, x)`
hard-codes one parent. `super().__init__(x)` instead asks for *the next
class in this object's method resolution order* — a difference that only
shows up with multiple inheritance, where the base you would have named is
not the next one to run:

```python
class Base:
    def __init__(self):
        print("Base", end=" ")

class Left(Base):
    def __init__(self):
        super().__init__()
        print("Left", end=" ")

class Right(Base):
    def __init__(self):
        super().__init__()
        print("Right", end=" ")

class Sub(Left, Right):
    def __init__(self):
        super().__init__()
        print("Sub", end=" ")

Sub()
# Output: Base Right Left Sub
```

Read the trace backwards from the class chain: `Sub.__init__` starts, its
`super()` goes to `Left` (first base), whose `super()` goes to `Right` —
**not** back to `Base`, because `Base` appears after `Right` in the order —
and only then does `Base` print, unwinding `Right`, `Left`, `Sub`. Every
class in the chain that cooperates by calling `super()` runs exactly once,
which is what makes diamond inheritance survivable at all.

The same code written with explicit parent calls runs `Base` twice and
skips `Right` entirely:

```python
class NBase:
    def __init__(self): print("NBase", end=" ")

class NLeft(NBase):
    def __init__(self):
        NBase.__init__(self)
        print("NLeft", end=" ")

class NRight(NBase):
    def __init__(self):
        NBase.__init__(self)
        print("NRight", end=" ")

class NSub(NLeft, NRight):
    def __init__(self):
        NLeft.__init__(self)
        NRight.__init__(self)
        print("NSub", end=" ")

NSub()
# Output: NBase NLeft NBase NRight NSub
```

`NBase` initializes twice — its `__init__` is not idempotent in general, so
state gets reset or doubled — and `NRight`'s half of construction runs only
because `NSub` remembered to call it by hand. Three rules make `super()`
safe: **call it with no arguments** (Python supplies the class and instance
from the method's context), **call it first or last, deliberately** (first
in `__init__` so the base sees initialized state — chapter 06's
`@dataclass` inheritance assumes base fields come first), and **let every
class in a hierarchy call it** — a middle class that does not breaks the
chain for everything above it.

## 7.3 The MRO: where a method actually comes from

When several bases define the same name, Python needs a deterministic
order. It computes one at class creation — the **method resolution
order**, C3 linearization — visible as `cls.__mro__`:

```python
class A:
    def who(self): return "A"

class B(A):
    def who(self): return "B"

class C(A):
    def who(self): return "C"

class D(B, C):
    pass

print(D().who())                         # Output: B
print([c.__name__ for c in D.__mro__])   # Output: ['D', 'B', 'C', 'A', 'object']
```

`D` itself first, then its bases in the order you wrote them, then their
bases — with `A` **once**, after both `B` and `C`, and `object` last. That
single appearance of `A` is the whole point: a lookup for `who` walks
`D` → `B` and stops (`B` defines it), and a lookup for `__init__` walks
past `D` and `B`, past `C`, and finds `A` — the diamond's shared base
reached through both paths without running twice. The three guarantees C3
gives: your declared base order is preserved, a class always appears after
its own bases, and the linearization is consistent across the hierarchy —
which means `super()` in §7.2 can walk the same list in the same direction
every time.

When the constraints contradict, Python refuses to create the class:

```python
class X: pass
class Y: pass
class P(X, Y): pass
class Q(Y, X): pass
class R(P, Q): pass
# Output: TypeError: Cannot create a consistent method resolution order (MRO) for bases X, Y
```

`P` demands `X` before `Y`, `Q` demands `Y` before `X`, and `R` inherits
both demands — no order satisfies them, so the class body never runs. The
fix is never to reorder the bases until it compiles; it is to stop
diamonds from carrying contradictory orders — usually by making the shared
base a mixin (§7.7) or by composition.

Reading `__mro__` is the debugging move for "which method ran?". Print it,
find where the name lives, and you know exactly what `super()` will visit
next from any class in the list. The lookup is also why deleting an
override (`del B.who` on the subclass that defined it) exposes the base's
version instead of raising — the name simply falls through the same walk
(a `del` on a name the class never had still raises `AttributeError`).

## 7.4 Duck typing: behavior over ancestry

An alternative to declaring the relationship: don't ask what a class
inherits, ask what it can do. [Chapter 02](02-types-and-variables.md)
called it duck typing — if it has the methods you call, it fits — and it is
why none of these three types share a base:

```python
def render(shape):
    return f"drawing {shape.width}x{shape.height}"

class Box:
    def __init__(self, w, h):
        self.width, self.height = w, h

class Window:
    def __init__(self, w, h):
        self.width, self.height = w, h

print(render(Box(2, 3)))                 # Output: drawing 2x3
print(render(Window(4, 5)))              # Output: drawing 4x5
```

`render` documents its contract in the attributes it touches —
`width` and `height` — and any object supplying them qualifies, including
one from a library that has never heard of your `Shape`. The same applies
to the built-ins: `len()` works on anything with `__len__`, iteration on
anything with `__iter__`, and chapter 04 showed a `for` loop running over
a generator, a dict and your own class with no shared ancestor between
them.

Duck typing has two spellings for *optional* behavior. The tolerant one
asks first:

```python
class Jsonish:
    def to_json(self): return "{}"

class Plain:
    pass

def dump(obj):
    try:
        return obj.to_json()
    except AttributeError:
        return "no to_json"

print(dump(Jsonish()))                   # Output: {}
print(dump(Plain()))                     # Output: no to_json
```

`try`/`except AttributeError` (EAFP — ask forgiveness, not permission) is
usually better than `hasattr` followed by a second lookup: one attempt, no
race, no duplicated attribute string. And when duck typing fails, it fails
loudly at the call:

```python
def shout(thing):
    return thing.speak().upper()

class Cat:
    def speak(self): return "meow"

print(shout(Cat()))                      # Output: MEOW
shout(3)
# Output: AttributeError: 'int' object has no attribute 'speak'
```

That `AttributeError` is the cost of the freedom: the error arrives at the
line that used the missing method, three functions away from any place you
could have declared a requirement. Whether that trade is right is the
question §7.5 answers — and note that `isinstance` is *not* the fix for
this failure mode; it only moves the complaint.

## 7.5 Abstract base classes: contracts you can enforce

Sometimes you want the declaration *and* the check: a documented interface
that cannot be instantiated until every required method exists. The
`abc` module provides it:

```python
from abc import ABC, abstractmethod

class Serializer(ABC):
    @abstractmethod
    def dumps(self, obj) -> str: ...

    @abstractmethod
    def loads(self, text): ...

class Json(Serializer):
    def dumps(self, obj):
        import json
        return json.dumps(obj)

    def loads(self, text):
        import json
        return json.loads(text)

s = Json()
print(s.dumps({"a": 1}))                 # Output: {"a": 1}
Serializer()
# Output: TypeError: Can't instantiate abstract class Serializer without an implementation for abstract methods 'dumps', 'loads'
```

An abstract method may have a body (the `...` here) — subclasses can call
it through `super()` — but the class cannot be instantiated while any
abstract method lacks an override. A subclass that implements only one of
the two gets the same refusal, naming the missing one:

```python
from abc import ABC, abstractmethod

class Serializer(ABC):
    @abstractmethod
    def dumps(self, obj) -> str: ...

    @abstractmethod
    def loads(self, text): ...

class Half(Serializer):
    def dumps(self, obj): return str(obj)

Half()
# Output: TypeError: Can't instantiate abstract class Half without an implementation for abstract method 'loads'
```

The check runs at **construction**, which is exactly where you want it:
a forgotten method becomes a two-line traceback in the test that builds
the object, not an `AttributeError` in production on the first call.
`isinstance` works with ABCs too, and there are two ways for an unrelated
class to join without inheriting:

```python
from abc import ABC, abstractmethod

class Serializer(ABC):
    @abstractmethod
    def dumps(self, obj) -> str: ...

    @abstractmethod
    def loads(self, text): ...

class Plain:
    def dumps(self, obj): return str(obj)
    def loads(self, text): return text

Serializer.register(Plain)
print(isinstance(Plain(), Serializer))    # Output: True — no inheritance involved
```

`register` makes `isinstance` say yes without giving `Plain` any code from
`Serializer` — useful for third-party types you cannot edit, and for the
`__subclasshook__` trick that lets an ABC recognize any class with the
right methods (the structural check an ABC can do, borrowed from duck
typing).

Which to use when: a **duck-typed protocol** (just call the method) when
the consumer needs one behavior and a clear `AttributeError` is a fine
failure; an **ABC** when many classes implement the contract, the contract
is documentation, and failing *early* matters — serialization, storage
adapters, plugin interfaces. What an ABC is not is a fix for §7.4's
`AttributeError`: it moves the failure earlier and gives it a name, but a
function that only calls `obj.speak()` still has no idea whether `obj` was
checked.

## 7.6 Overrides, substitution, and the rule that keeps them honest

The second promise of inheritance — the subclass stands in for the base —
has a name: a `Square` used where a `Rectangle` is expected must behave
like a rectangle *for every operation the base guarantees*. Break it and
code written against the base fails only when a subclass is plugged in:

```python
class Rectangle:
    def __init__(self, w, h):
        self.w, self.h = w, h

    def set_size(self, w, h):
        self.w, self.h = w, h

    def area(self):
        return self.w * self.h

class Square(Rectangle):
    def set_size(self, w, h):
        if w != h:
            raise ValueError("squares stay square")
        self.w = self.h = w

def stretch(r):
    r.set_size(3, 5)
    return r.area()

print(stretch(Rectangle(1, 1)))           # Output: 15
stretch(Square(1, 1))
# Output: ValueError: squares stay square
```

`stretch` only uses what `Rectangle` promises — call `set_size`, read
`area` — and the `Square` override makes a legal call raise. Nothing in
Python stopped it: `isinstance(Square(), Rectangle)` is `True`, the
signatures match, the override compiled. This is the Liskov substitution
rule, and it is on you to hold it: **an override may accept more than the
base, never less; it may promise more, never contradict.** Widening the
parameters (`set_size(self, w, h=None)`) is safe; narrowing them or
rejecting inputs the base accepts is not.

The mechanical version of the rule, which linters can check: keep
signatures compatible (add only optional parameters), keep the return type
assignable, and do not raise an exception the base never raises for that
input. The design version is shorter — if a subclass needs to refuse what
the base accepts, the hierarchy is wrong; the two classes are not
substitutes, and §7.7 is the exit.

`NotImplemented` from chapter 03 plays the same role for operators: an
`__eq__` that returns it for foreign types lets Python fall back instead
of guessing, which is why "refuse cleanly" beats "raise here" across a
hierarchy.

## 7.7 When subclassing is the wrong tool

Inheritance is the wrong tool in four recognizable situations, each with a
cheaper alternative.

**You want shared code, not a shared identity.** A `ReprMixin` (or a
module-level helper — chapter 11) gives every class a `__repr__` without
claiming any of them *is* a mixin:

```python
class ReprMixin:
    def __repr__(self):
        return f"{type(self).__name__}({self.__dict__})"

class Point(ReprMixin):
    def __init__(self, x, y):
        self.x, self.y = x, y

print(Point(1, 2))                       # Output: Point({'x': 1, 'y': 2})
```

A mixin works because it carries only methods and no state or `__init__`
of its own — but if you ever find a mixin that *needs* `__init__`, the
relationship you want is composition.

**You want one object to use another.** A car *has an* engine; it is not
an engine, and `Car(Engine)` would inherit `start()` as `car.start()`
while every other engine method leaks into the car's namespace:

```python
class Engine:
    def start(self):
        return "vroom"

class Car:
    def __init__(self):
        self.engine = Engine()

    def drive(self):
        return self.engine.start() + "!"

print(Car().drive())                      # Output: vroom!
```

Composition keeps the interface explicit — `car.engine.start()` — lets you
swap the engine at runtime, and keeps unrelated methods out of `dir(car)`.
The test: **if you can't say "an X is a Y" with a straight face, it's
`has-a`.** A `Dog` is an `Animal`; a `Car` is not an `Engine`; a `Stack`
is arguably not a `list`, which brings up the fourth case.

**You are subclassing a built-in to get its behavior.** It compiles, and
then the base's methods build *base* objects:

```python
class Stack(list):
    def push(self, x):
        self.append(x)

s = Stack()
s.push(1)
print(type(s + []).__name__)              # Output: list
print(type(s[:]).__name__)                # Output: list
```

`+` and slicing return plain `list`, so the `push` you added quietly
disappears after any operation that constructs a new sequence — the
half-typed object is worse than no subclass. Compose (`self._items =
[]`) or, when you truly want the sequence behavior, accept that you are
writing a `list` and override the specific methods that must differ.

**The base's internals are not a contract.** This is the fragile base
class problem: subclass a class you don't control (or one your team keeps
editing) and a private `_helper` rename or a changed call order breaks you
silently — your override runs against internals that were never promised.
The defenses: depend on documented methods only, keep overrides thin
(usually just `super()` plus a little), prefer registering with an ABC
(§7.5) over inheriting from a concrete class, and when the relationship
is only "behaves like", use a `Protocol` (chapter 08's subject) to get the
type checker's blessing with no runtime hierarchy at all.

The summary test, in order: **is it a substitution?** (§7.6), **is it a
has-a?** (compose), **is it only shared code?** (mixin or function),
**is it only a shape?** (duck typing or `Protocol`). Subclassing is the
right answer when the answer to the first is yes and the others are no —
which is rarer than the syntax makes it look.

## Where this shows up in real projects

1. **Exception hierarchies** — `class PaymentError(AppError)` with
   `InvalidCard(PaymentError)`: `except AppError` catches the family, each
   subclass adds context, and `super().__init__(msg)` chains the messages —
   chapter 09 builds this in full.
2. **Framework extension points** — Django models, unittest `TestCase`,
   plugin base classes: you override `save()` or `setUp()` and call
   `super()` because the framework's `__init__` and registration logic
   live in the base. The MRO decides which base runs when the framework
   itself mixes several in.
3. **Serialization and storage adapters** — an ABC with `dumps`/`loads`,
   `Json`, `Pickle` and `Msgpack` implementations behind one factory:
   `isinstance` checks in config, `TypeError` at construction if an
   adapter forgets a method.
4. **Duck-typed internals** — anything written against a protocol rather
   than a type: test doubles with the right methods, file-likes with
   `read()`/`write()`, iterables with `__iter__`, and `render(shape)`
   style functions that accept whatever object supplies the attributes.
5. **Composition in domain code** — `Order` holding `Money` and
   `Address` objects, `Car` delegating to `Engine`: the object graph of
   almost every well-factored codebase, where inheritance appears only at
   the exception and interface layers.

## Common mistakes

- **`Base.method(self, ...)` instead of `super()`.** It hard-codes one
  parent, so reordering bases or inserting a middle class silently skips
  it — and with diamonds the base runs twice. Fix: `super()` with no
  arguments, called by every class in the chain.
- **Forgetting `super().__init__` in a subclass constructor.** The base's
  attributes never get set, and the `AttributeError` surfaces far from the
  constructor. Fix: call `super().__init__(...)` first, then set your own
  fields — or delete your `__init__` entirely when the base's suffices.
- **A middle class that doesn't call `super()`.** Everything above it in
  the MRO is skipped for every instance of the leaf. Symptom: a base's
  `__init__` or `setup` "randomly" not running. Fix: the chain rule —
  every override of a `super()`-using method must call `super()` itself.
- **Reading the hierarchy and guessing the order.** `D(B, C)` puts `B`
  first, but the shared base lands after both — guesses are how you pick
  the wrong `__init__`. Fix: `print(cls.__mro__)`, one line, no debate.
- **Contradictory base orders.** `P(X, Y)` and `Q(Y, X)` mixed into one
  class raises `TypeError: Cannot create a consistent method resolution
  order (MRO)`. Fix: don't reorder to make it compile — restructure into a
  mixin plus composition.
- **An override that narrows the contract.** `Square.set_size` rejecting
  unequal sides makes base-typed callers raise; `isinstance` still says
  `True`. Fix: accept everything the base accepts, or admit the classes
  aren't substitutes and stop inheriting.
- **Duck typing's failure arriving late.** `thing.speak()` on an object
  that lacks it raises `AttributeError` at the call site, far from any
  declaration. Fix: for one-behavior calls, accept it (clear failure);
  for shared contracts, an ABC checked at construction.
- **Subclassing `list`/`dict` and inheriting construction.** `+`,
  slicing and `copy` return the base type, so subclass-only methods vanish
  mid-expression. Fix: compose a list as an attribute, or override every
  constructing method — usually compose.
- **Subclassing for `isinstance` alone.** Inheriting just to pass an
  `isinstance` check drags in every base method and promises substitution
  you don't intend. Fix: `ABC.register`, a `Protocol` (chapter 08), or
  just check for the method you actually call.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **Inheritance walk.** Run §7.1's `Animal`/`Dog`, then add
   `class Puppy(Animal)` with `def speak(self): return super().speak() +
   " (tiny)"`, and print `Puppy("pip").speak()`, `isinstance(p, Dog)`
   for `p = Puppy("pip")`, and `Animal.speak(d)`.
   **Observe:** `rex says woof` from the override, `... (tiny)` — the
   base's `...` with your text appended, no copy of the method involved;
   `isinstance(p, Dog)` is `False` (siblings don't substitute), and
   `Animal.speak(d)` returns `...`, the unbound call proving methods are
   class attributes.
2. **The `super()` trace.** Run §7.2's cooperative `Sub` and the naive
   `NSub`, printing each on its own line; then delete the
   `super().__init__()` line from `Right.__init__` and run `Sub()` again.
   **Observe:** `Base Right Left Sub` versus `NBase NLeft NBase NRight
   NSub` — `Base` twice and `Right` skipped in the naive version — and
   without `Right`'s `super()`, `Base` never runs at all: `Sub()`
   prints `Right Left Sub` and any `Base` state is missing.
3. **Read the MRO.** Print `D.__mro__` from §7.3, then
   `D.__mro__.index(A)`, `D().who()`, `super(B, D()).who()` — plus the
   contradictory `R(P, Q)` class.
   **Observe:** `['D', 'B', 'C', 'A', 'object']`, `A` at index 3,
   `B` wins the `who` lookup while `super(B, D())` continues *after* `B`
   and answers `C`, and the contradictory hierarchy raises
   `TypeError: Cannot create a consistent method resolution order (MRO)
   for bases X, Y` before any body runs.
4. **Duck typing lab.** Run §7.4's `render`, `dump` and `shout`; add a
   third `render`-compatible class from an unrelated hierarchy and a
   `Len` object with `__len__` returning `7`; then `hasattr` versus
   `try`/`except` on `Plain`.
   **Observe:** both shapes render with no shared base, `len()` answers
   `7` from the protocol alone, `dump` returns `no to_json` without a
   crash, and `shout(3)` raises `AttributeError: 'int' object has no
   attribute 'speak'` at the call.
5. **ABC enforcement.** Run §7.5's `Serializer`, then instantiate the
   abstract class, build `Half` with one method, and `register` a third
   class that implements both.
   **Observe:** `Json.dumps({"a": 1})` prints `{"a": 1}`; the abstract
   class refuses with a `TypeError` naming `'dumps', 'loads'`; `Half`
   refuses with `'loads'`; the registered class passes `isinstance` with
   no inheritance.
6. **Break substitution.** Run §7.6's `stretch` on both classes; then
   widen the `Square` override to accept `h=None` (defaulting to `w`)
   and call it with one argument.
   **Observe:** the rectangle prints `15`, the square raises
   `ValueError: squares stay square` on a call the base accepts — the
   exact violation — and the widened signature accepts *more* inputs,
   which is the legal direction.
7. **Inheritance versus composition.** Build §7.7's `ReprMixin`, `Car`
   and `Stack`; print `dir(Car())` length versus `dir(Engine())` if you
   give `Engine` three methods, run `type(s + [])`, and time
   constructing a `Stack` subclass versus a composed class holding a
   list.
   **Observe:** `Point({'x': 1, 'y': 2})` from the mixin, `Car.drive()`
   returning `vroom!` with `car.engine.start()` explicit, `list` from
   both `+` and slicing on the `Stack` subclass, and the composition
   keeping `dir()` free of methods it doesn't promise.

That loop — edit, run, read the error — is chapter 01's feedback cycle,
now pointed at the hierarchy: every `TypeError` here is Python telling you
which class, which name, and (with `__mro__`) in what order it looked.

## Questions

1. What does `class Dog(Animal):` actually give `Dog` — where do the
   inherited methods come from, why is there no copying involved, and what
   does `isinstance` test versus what duck typing tests?
2. Why is `Base.__init__(self, x)` a bad habit even when it runs
   correctly? Using §7.2's `Sub`, walk the `super()` chain class by class
   and explain the printed order; then explain what the naive `NSub`
   output proves goes wrong.
3. State the three guarantees of the C3 linearization, and read
   `D.__mro__` from §7.3: why does `A` appear once, after both `B` and
   `C`, and what does that guarantee about a shared base's `__init__`?
   What does the `R(P, Q)` `TypeError` mean and what is the real fix?
4. Define duck typing in one sentence and connect it to chapter 02 and to
   the protocols `len()` and `for` rely on. Show both spellings for
   optional behavior, and say when a missing method's `AttributeError` is
   an acceptable failure.
5. What does `@abstractmethod` enforce, and *when* does the enforcement
   fire? Give the exact failure for instantiating `Serializer` and for the
   one-method `Half`, and explain what `register` does and does not buy
   you.
6. State the substitution rule both ways — what an override may widen and
   what it may never narrow — and walk §7.6's `stretch` to show why
   `isinstance(Square(), Rectangle)` being `True` does not make the
   hierarchy sound. What can a checker verify, and what can't it?
7. Name the four situations where subclassing is the wrong tool, the
   alternative for each, and the "has-a" test. Why does subclassing
   `list` leak base-typed objects from `+` and slicing, and what does the
   fragile base class problem protect against?

## Answers

1. `class Dog(Animal):` makes `Animal` the next entry in `Dog`'s
   attribute lookup: a name missing on `Dog` (and on the instance) is
   found on `Animal`, so `Dog("rex")` uses the inherited `__init__` while
   `speak` is the override. Nothing is copied — `Animal.speak` stays one
   function on `Animal` and is resolved at call time, so base changes
   appear in subclasses immediately. `isinstance(d, Animal)` tests
   *nominal* ancestry (did the class list that base) and is what `except`,
   `super()` and ABCs use; duck typing tests *behavior* — does the object
   supply the attributes/methods the caller uses — with no shared
   ancestor required, which is what `render(shape)` in §7.4 does.

2. `Base.__init__(self, x)` hard-codes one parent: correct only while the
   hierarchy stays exactly as written, and wrong the moment bases are
   reordered, a middle class appears, or several parents share a base.
   §7.2's trace: `Sub.__init__` calls `super()` → `Left.__init__` →
   `super()` → `Right.__init__` (Left's parent in the order) →
   `super()` → `Base.__init__`, which prints first; then `Right`,
   `Left`, `Sub` print on the way out: `Base Right Left Sub`. The naive
   `NSub` prints `NBase NLeft NBase NRight NSub` — `NBase` constructed
   twice (state reset) and `Right`'s initialization only running because
   `NSub` called it by hand; drop any explicit call and that half of the
   object is simply never built.

3. C3 guarantees: the declared base order is preserved (local precedence),
   every class appears after all of its own bases, and the linearization
   is consistent across the hierarchy — so the same walk is used for
   every lookup and `super()` can rely on it. `D.__mro__` is
   `['D', 'B', 'C', 'A', 'object']`: `A` must come after `B` (rule 2)
   and after `C` (rule 2), and `B`/`C` must keep the written order (rule
   1), so `A` lands once, last before `object` — one visit, one
   `__init__`, no double initialization of the diamond's base. The
   `R(P, Q)` `TypeError` says no order can satisfy `P`'s `X` before `Y`
   and `Q`'s `Y` before `X`; the fix is structural — shared base as a
   mixin or composition — not shuffling base lists until it compiles.

4. Duck typing: code depends on what an object *does*, not what it
   inherits. It is chapter 02's rule aimed at interfaces, and it is the
   same mechanism under `len()` (`__len__`), `for` (`__iter__`) and
   chapter 04's iterator protocol — the built-ins never see your class's
   ancestry, only its methods. For optional behavior: `hasattr(obj, "x")`
   before use, or the EAFP spelling `try: obj.x() except AttributeError:
   ...`, which does one lookup instead of two and is the usual choice. A
   missing method's `AttributeError` is acceptable when the call site is
   the contract — one behavior, a clear failure naming the method — and
   when a declared interface would be checked anyway, use an ABC or
   `Protocol` instead.

5. `@abstractmethod` marks a method a subclass must override: the class
   cannot be instantiated while any remains unimplemented (a body may
   exist for `super()` calls). Enforcement fires at **construction**:
   `Serializer()` raises `TypeError: Can't instantiate abstract class
   Serializer without an implementation for abstract methods 'dumps',
   'loads'`, and `Half()` (one method) raises the same with
   `'loads'` — so a forgotten method fails in the test that builds the
   object. `register(Plain)` makes `isinstance(Plain(), Serializer)`
   return `True` with **no code inherited** — it buys participation in
   checks and `except` clauses only; `Plain` still must implement the
   methods itself, and it receives none of `Serializer`'s behavior.

6. Widened: an override may accept *more* than the base — extra optional
   parameters, a broader type — and promise more (a richer return).
   Narrowed: it may never reject an input the base accepts, raise an
   exception the base doesn't for that input, or promise less than the
   base's return contract. In §7.6, `stretch` uses only `Rectangle`'s
   guarantees (`set_size`, `area`), so the `Square` raising on
   `w != h` violates them — yet `isinstance(Square(), Rectangle)` is
   `True` because the check tests ancestry, not behavior; that is the
   gap. A checker can verify signatures, parameter optionality and
   return types mechanically; it cannot know that refusing unequal sides
   breaks callers — the semantic half stays in review.

7. Four situations: **shared code without shared identity** → mixin or a
   module function (a `ReprMixin` gives `__repr__`, claims no `is-a`);
   **one object using another** → composition (`Car` *has an* `Engine`,
   `car.engine.start()` explicit); **subclassing a built-in for its
   behavior** → compose or override every constructing method, because
   `+` and slicing on `Stack(list)` return plain `list` and the subclass
   methods vanish mid-expression; **depending on a base's internals** →
   the fragile base class problem, defended by using documented methods
   only, thin `super()`-calling overrides, ABC registration or
   `Protocol`. The has-a test: if you can't say "an X is a Y" with a
   straight face, it's `has-a` — a `Dog` is an `Animal`, a `Car` is not
   an `Engine`.

## What you know now

- Subclassing is an attribute-lookup fallback, not a code copy: `Dog`
  finds `Animal`'s names at call time, `isinstance` tests nominal
  ancestry, and plain inheritance needs no `super()` — only overrides of
  `super()`-using methods do.
- `super()` means *next in this object's MRO*, not *my parent*: called
  with no arguments by every cooperating class, it runs each base exactly
  once through a diamond, where explicit `Base.__init__` calls run the
  base twice and skip parents you forgot to name.
- The MRO (C3) is computed at class creation — declared order preserved,
  each class after its bases, shared bases appearing once — readable as
  `cls.__mro__`, and contradictory orders raise `TypeError: Cannot
  create a consistent method resolution order (MRO)` instead of
  guessing.
- Duck typing is the ancestry-free contract: `render(shape)`, `len()`
  and `for` all work on behavior alone, optional behavior is probed with
  `try`/`except AttributeError` (or `hasattr`), and a missing method
  fails loudly at the call site.
- Abstract base classes make the contract declarative and fail at
  construction — `TypeError` naming the missing methods — with
  `register` adding `isinstance` participation without inheritance.
- The substitution rule bounds overrides: accept more, never less; an
  override that rejects what the base accepts breaks callers even though
  `isinstance` says `True` — the semantic half no checker can see.
- Subclassing is the wrong tool for shared code (mixin/function),
  has-a relationships (composition), built-in reuse (base-typed results
   leak from `+` and slicing) and anything depending on another class's
   internals — the fragile base class problem — with `Protocol` (chapter
   08) as the shape-only alternative.

Next: Protocols and composition — chapter 08: structural typing with
`Protocol`, `Enum`, and the composition-over-inheritance argument with the
receipts.
