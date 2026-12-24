---
layout: default
title: Interfaces and composition
parent: Java
nav_order: 8
---

# Interfaces and composition

An interface is a contract the compiler enforces: you declare what a type can
do, every implementor writes the how, and call sites depend only on the
promise. No shared state, no constructor, no base-class baggage - which is
exactly why Java gave interfaces the one thing classes could not have: many of
them at once.

This chapter finishes the object model. You will learn what an interface
really guarantees (and what its fields quietly are), how `default` methods let
an API grow without breaking every implementor, why enums are full classes
with one instance per constant, and the composition-over-inheritance argument -
with a runnable example showing the damage inheritance does and the
composed version that does not have it.

## 8.1 What an interface really guarantees

An interface declares method signatures - and since Java 8, method bodies via
`default` - but no per-instance state. A class `implements` it and must
provide every non-default method:

```java
interface Shape {
    double area();
    String name();
}

class Circle implements Shape {
    private final double r;
    Circle(double r) { this.r = r; }

    @Override public double area() { return Math.PI * r * r; }
    @Override public String name() { return "circle"; }
}

class Rect implements Shape {
    private final double w, h;
    Rect(double w, double h) { this.w = w; this.h = h; }

    @Override public double area() { return w * h; }
    @Override public String name() { return "rect"; }
}

public class Contract {
    public static void main(String[] args) {
        Shape[] shapes = { new Circle(1), new Rect(2, 3) };
        for (Shape s : shapes)
            System.out.printf("%s -> %.2f%n", s.name(), s.area());
        // Output: circle -> 3.14
        //         rect -> 6.00
        // missing a method? javac: Circle is not abstract and does not
        //   override abstract method name() in Shape
    }
}
```

Three things are guaranteed, and they are worth naming precisely:

1. **Every implementor has every method.** The compile error above is the
   whole feature: a type cannot be handed to code expecting `Shape` unless it
   actually behaves like one.
2. **The reference sees only the contract.** `Shape s` lets you call `area()`
   and `name()` - nothing else, even when the object has ten more methods.
   Depend on the narrowest promise you need.
3. **Many contracts, one class.** A class can implement any number of
   interfaces, because an interface carries no constructor and no instance
   state to fight over. This is the answer to chapter 07's open question:
   code sharing across *unrelated* classes lives here, not in a second
   `extends` slot.

An interface variable can hold any implementor, any subclass of an implementor,
and `null` - and `instanceof` against an interface is cheap and common, since
a class may pass many interface tests:

```java
void describe(Object o) {
    if (o instanceof Shape s)  System.out.println("shape: " + s.name());
    else if (o instanceof Comparable<?>) System.out.println("comparable");
    else System.out.println("something else");
}
```

## 8.2 The rules the compiler enforces

Everything an interface member implicitly is, written out:

- **Methods are `public abstract`** unless they are `default`, `static`, or
  `private`. So an implementing method *must* be `public` - writing it
  package-private gives `attempting to assign weaker access privileges; was
  public`, the same error an override gets (chapter 07).
- **Fields are `public static final`** - constants. There is no such thing as
  an instance field in an interface, because there are no instances.
- **Nested types are implicitly `static`** - a class declared inside an
  interface is a top-level class that happens to be named `Outer.Inner`.
- **A class that implements an interface must implement all of it** (or be
  `abstract` itself), and overriding rules from chapter 07 apply verbatim:
  covariant returns fine, narrower access not allowed, wider checked
  exceptions not allowed.

The error messages worth recognizing:

```
Circle is not abstract and does not override abstract method name() in Shape
attempting to assign weaker access privileges; was public
Rectangle is not abstract and does not override abstract method area() in Shape
```

Interfaces also compose with inheritance: `interface B extends A` inherits
A's methods (and may add defaults), and a class implementing `B` satisfies `A`
too. `extends` in an interface means *contract extends*, not state extends -
there is no state to inherit, only signatures and default bodies.

## 8.3 Constants in interfaces (and why they are usually a smell)

Because interface fields are `public static final`, interfaces are a
traditional home for constants:

```java
interface Limits {
    int MAX_RETRIES = 3;
    long TIMEOUT_MS = 500;
}

public class Constants {
    public static void main(String[] args) {
        System.out.println(Limits.MAX_RETRIES);   // Output: 3
        // Limits.MAX_RETRIES = 5;   // error: cannot assign a value to final
                                      //   variable MAX_RETRIES
    }
}
```

The trap: `implements` puts every constant into the class's namespace. A class
implementing two interfaces that both declare `MAX_RETRIES` collides, and a
constant that belongs to one subsystem leaks into every class that merely
implements the behavior interface. Prefer constants next to the code that uses
them (a `final class Limits` with `private` constructor), or an `enum` when
the values form a set (§8.6). Keep interfaces for behavior.

## 8.4 `default` methods: mixins and API evolution

Before Java 8, adding a method to an interface broke every implementor in
every library. `default` gives the method a body, so old classes keep
compiling:

```java
interface Logger {
    void log(String msg);

    default void logError(String msg) { log("ERROR: " + msg); }
    default void logInfo(String msg)  { log("INFO: " + msg); }
}

class ConsoleLogger implements Logger {
    @Override public void log(String msg) { System.out.println(msg); }
}

public class Defaults {
    public static void main(String[] args) {
        Logger l = new ConsoleLogger();
        l.logError("disk full");
        // Output: ERROR: disk full
    }
}
```

There are two honest uses, and they are different animals:

- **Mixin:** a small capability any implementor may switch on - `logError`
  above, `Comparable`'s default `compareTo` chaining, `Iterable`'s `forEach`.
  The class gets behavior it did not write.
- **API evolution:** a new operation on an existing interface, with a default
  body so the ten thousand existing implementors survive the upgrade.

When two interfaces supply the *same* default, the class must choose:

```java
interface Flyer   { default String move() { return "flying"; } }
interface Swimmer { default String move() { return "swimming"; } }

class Duck implements Flyer, Swimmer {
    @Override public String move() { return Flyer.super.move(); }  // or Swimmer's
    // Without this override javac says:
    //   Duck inherits unrelated defaults for move() from types
    //   Flyer and Swimmer
}
```

The rule: **the class's own method always beats any default**, and when the
class stays silent, an explicit override is required for a genuine conflict.
`Flyer.super.move()` names the interface whose version runs - `super` alone
would mean the superclass, which has nothing to do with it.

Defaults also grew **`private` methods** (Java 9): helpers shared by several
defaults in the same interface, invisible to implementors - the interface can
refactor its own code without changing the contract.

## 8.5 Static methods, nested types, and the shape of an API

Interfaces take `static` methods too - a natural home for factories and
helpers that belong to the contract rather than to any implementor:

```java
interface Money {
    long cents();
    String currency();

    static Money of(long cents, String currency) {
        return new Money() {
            @Override public long cents() { return cents; }
            @Override public String currency() { return currency; }
        };
    }
}

public class Statics {
    public static void main(String[] args) {
        Money m = Money.of(499, "EUR");
        System.out.println(m.cents() + " " + m.currency());
        // Output: 499 EUR
        // Money.of is not inherited by implementors:
        //   new Money() { ... }.of(...)  is not how statics work
    }
}
```

`static` interface methods are **not** inherited - call them on the interface
itself, never through an implementor. Combined with nested types (an
interface may declare enums, records, and classes inside itself), the pattern
is an API that ships its own factory, its own value types, and its own
constants in one name - which is exactly how `Comparator` and
`Map.Entry` are laid out.

## 8.6 Enums: a real class with one instance per behavior

An enum is a class. The constants are `public static final` instances of that
class, and each constant can carry fields, a constructor, and methods - the
"one constant, one behavior" pattern with no `switch` in sight:

```java
enum Planet {
    MERCURY(3.303e+23, 2.4397e6),
    EARTH  (5.976e+24, 6.37814e6),
    MARS   (6.421e+23, 3.3972e6);

    final double mass;      // public static final fields on each instance
    final double radius;

    Planet(double mass, double radius) {   // constructor runs once per constant
        this.mass = mass;
        this.radius = radius;
    }

    double surfaceGravity() { return 6.67300E-11 * mass / (radius * radius); }

    double weight(double otherMass) {
        return otherMass * surfaceGravity();
    }
}

public class Planets {
    public static void main(String[] args) {
        System.out.println(Planet.EARTH.surfaceGravity() > Planet.MARS.surfaceGravity());
        System.out.println((int) Planet.EARTH.weight(70));   // gravity m/s^2
        // Output: true
        //         68
    }
}
```

The properties that make enums the right tool for sets of values:

- **Safe identity.** `==` compares references, and there is exactly one
  instance of each constant - unlike `Integer`, where boxing made `==` lie
  outside the cache (chapter 02). `==` on enums is the correct check.
- **Real class features.** Fields (not just constants), constructors, methods,
  and they may implement interfaces - though a class cannot `extend` an enum,
  because enums implicitly `extends java.lang.Enum`. No subclass can be
  sneaked in, which is the point: `switch` on an enum can be exhaustive.
- **No accidental instances.** The constructor is private; `new Planet(...)`
  does not compile. You get exactly the constants, plus anything `values()`
  returns.
- **`values()` and `valueOf()` come free** - the first gives a freshly copied
  array of the constants in declaration order, the second maps a name
  (`Planet.valueOf("EARTH")`).

`switch` over an enum is where exhaustiveness pays off (chapter 14 makes this
a compile-time guarantee with sealed types):

```java
static String day(Planet p) {
    return switch (p) {
        case MERCURY -> "hot";
        case EARTH   -> "home";
        case MARS    -> "red";
    };
}
```

## 8.7 Sealed interfaces: contracts that say who may sign them

Java 17 lets a contract close its own set of implementors with `sealed`,
`permits`, and `non-sealed` - the missing half of a hierarchy you want to
match on exhaustively:

```java
sealed interface Event permits Click, Key, Scroll {}
record Click(int x, int y) implements Event {}
record Key(String key) implements Event {}
record Scroll(int dy) implements Event {}
```

`permits` names the legal implementors (often implied by the same file), so
the compiler knows the full set: a `switch` over `Event` with no `default`
either covers all three or fails to compile. `non-sealed` opts a sub-hierarchy
back open when a plugin must extend it. The reasoning, and the full
exhaustiveness story, are chapter 14's - here it matters because it is the
interface form of the abstract-class-with-known-children pattern, without the
single-inheritance cost.

## 8.8 Composition over inheritance: the receipts

The advice "favor composition over inheritance" is old and usually right.
Here is the damage, then the fix, in code you can run.

**The inherited version.** A `Bird` hierarchy where `Flyer` is wrong for one
member:

```java
class Bird {
    String name() { return "bird"; }
    String move() { return "flapping"; }
}

class Penguin extends Bird {
    @Override String move() { return "swimming"; }   // fine so far
    // but every Penguin is still promised fly()-shaped behavior:
}

class FlyBird extends Bird {
    void fly() { System.out.println(name() + " soars"); }
}

public class Hierarchy {
    public static void main(String[] args) {
        Bird b = new Penguin();
        System.out.println(b.move());     // Output: swimming
        // FlyBird f = new Penguin();      // error: incompatible types
        // The hierarchy answered "what is a bird" for every member at once,
        // and the answer was wrong for one of them.
    }
}
```

One inheritance decision bundles *every* member: if `Penguin` cannot be a
`FlyBird`, it cannot be the thing that shares `Bird`'s movement code either -
even though it is exactly that. Every new axis of variation (can it swim?
can it dive? is it a pet?) becomes a subclass explosion, and the base class
grows public surface no subclass asked for.

**The composed version.** Behavior becomes a field - a strategy you can
change per instance, per call, even at runtime:

```java
class Animal {
    private final String name;
    private final Mover mover;                  // has-a, not is-a
    Animal(String name, Mover mover) { this.name = name; this.mover = mover; }
    String move() { return mover.move(name); }
    String name() { return name; }
}

interface Mover { String move(String who); }

class Walking implements Mover {
    public String move(String who) { return who + " walks"; }
}
class Swimming implements Mover {
    public String move(String who) { return who + " swims"; }
}

public class Composed {
    public static void main(String[] args) {
        Animal penguin = new Animal("Tux", new Swimming());
        Animal duck    = new Animal("Daffy", new Walking());
        System.out.println(penguin.move());   // Output: Tux swims
        System.out.println(duck.move());      // Output: Daffy walks
        // duck now swims too - swap the strategy, not the class:
        // ... new Animal("Daffy", new Swimming())
    }
}
```

The receipts, stated plainly:

- **Independence.** `Animal` compiles against `Mover`, not against any
  concrete mover. Adding `Flying` touches one new class - not the animal, not
  its subclasses, not the ones already written.
- **Per-instance variation.** Two ducks can move differently. Inheritance
  gives one behavior per class, forever.
- **No leaky base class.** `extends ArrayList` (a real and common mistake)
  inherits `removeRange`, internal modCount bookkeeping, and every future
  method the JDK adds - the class you extend is a class you must now track
  forever. Wrap the list instead: expose the four methods callers need.
- **Testability.** A `Mover` is a one-method interface: hand it a fake in a
  test and assert on it. Subclassing to fake behavior requires the base
  class to be designed for it.

**When inheritance is still right.** Three tests must all pass:

1. **It is an `is-a`.** A `Savings` *is an* `Account`. A `Penguin` *is a*
   `Bird` - but the `fly` axis says the hierarchy was drawn in the wrong
   place, not that composition wins.
2. **It is substitutable.** Everywhere the supertype is used, the subtype
   keeps every promise (Liskov, chapter 07) - no override that throws
   "unsupported", no inherited method that lies.
3. **You own the hierarchy.** Subclassing across library boundaries
   (`extends ArrayList`, `extends Thread`) couples you to internals you do
   not control. `implements` an interface from that library instead.

The decision in one line: **inherit when the type relationship is real and
permanent; compose when you are borrowing behavior.** A class with one
`implements` and two strategy fields survives changes that break a
four-level `extends` chain.

## 8.9 Interfaces versus abstract classes: the chapter 07 payoff

Chapter 07 asked when an abstract class beats an interface; now both halves
are on the table:

| Need | Interface | Abstract class |
| --- | --- | --- |
| Multiple of them on one class | yes - any number | no - one `extends` |
| Per-instance state | no (constants only) | yes - fields, any visibility |
| Constructors / init logic | no | yes |
| Non-public helpers | `private` defaults only (Java 9+) | yes, naturally |
| Shared code for implementors | `default` methods | ordinary methods |
| A guarantee the compiler enforces | the contract itself | only for abstract methods |
| Code sharing across unrelated types | the only option | impossible |

The practical rule: **start from the interface.** Define the contract the call
site needs, implement it in one class, and promote to an abstract class only
when subclasses genuinely share state or constructor logic that `default`
methods cannot express. An abstract class is a stronger commitment - one
inheritance slot, consumed - while an interface is a promise you can add to
(with `default`) and implement from anywhere.

## Where this shows up in real projects

1. **Every framework you use is interface-first** - `Comparable`,
   `Runnable`, `Callable`, `Iterator`, `List`, `Serializable`. You implement
   the contract; the framework owns the loop (chapters 10 and 11).
2. **Plugin and strategy seams** - payment gateways, storage backends,
   exporters: one interface, N implementations selected by configuration,
   swapped without touching callers (§8.8's `Mover` in production shape).
3. **API evolution without a major version** - `Collection.stream()`,
   `List.of`, `Iterable.forEach`: all shipped as defaults so millions of
   existing implementors kept compiling.
4. **`enum` as domain vocabulary** - order states, roles, HTTP status groups:
   exhaustiveness in `switch`, safe `==`, no stringly-typed bugs (§8.6).
5. **`Comparator` composition** - `thenComparing`, `reversed`, `nullsLast`
   are default and static methods chained into sort orders (chapter 10).
6. **Sealed hierarchies in parsers and ASTs** - `permits` plus records gives
   a `switch` the compiler proves complete (chapter 14).
7. **`implements Serializable` as a marker** - an empty interface that
   guarantees nothing except a type test the runtime can make (chapter 12).
8. **Test doubles** - mocks and fakes implement your interface, which is the
   cheapest argument for depending on contracts instead of concrete classes.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `Duck inherits unrelated defaults for move() from types Flyer and Swimmer` | Two interfaces provide the same default and the class does not choose | Override the method in the class, calling `Flyer.super.move()` to pick a side |
| `attempting to assign weaker access privileges; was public` on an implementing method | Interface methods are implicitly `public` | Declare the implementing method `public` |
| `Circle is not abstract and does not override abstract method name() in Shape` | A new abstract method was added to the interface and this class predates it | Implement it, or make the class `abstract` - which is why `default` exists |
| A class's constants collide with another interface's `MAX_RETRIES` | `implements` imports every `public static final` field into the class namespace | Move constants to a dedicated final class, or use an `enum` |
| `switch` on an enum silently takes the wrong branch | An old `default` arm hides a constant added later | Delete `default` (when exhaustive) or handle every constant by name |
| `enum ==` works but `Integer ==` lies outside the cache | Enums have exactly one instance per constant; boxed `Integer` may share or not (chapter 02) | `==` on enums, `.equals()` on boxed values - always |
| `new Planet(...)` or `new Money()` does not compile | Enum constructors are private; interfaces cannot be instantiated | `Planet.EARTH`, `Money.of(...)` - constants and factories |
| Subclass explodes into `BirdFlySwimPet` combinations | One inheritance axis bundles every behavior; each variation multiplies classes | Extract behaviors into interfaces and compose them as fields (§8.8) |
| `extends ArrayList` breaks when the JDK adds a method | The superclass is not yours; its internals and future surface are inherited | Wrap the list; expose only the methods callers use, `implements List` if a contract is needed |
| A `switch` over interfaces needs a `default` or misses a case | The compiler cannot know all implementors of an open interface | Make the hierarchy `sealed` + `permits` (chapter 14) for exhaustive matching |

## Practice

Work these in one file, breaking each on purpose before fixing it.

1. Contract lab: implement §8.1's `Shape` minus one method and compile.
   **Observe:** `Circle is not abstract and does not override abstract
   method name() in Shape` - then make the class `abstract` and watch the
   error move to `new Circle(...)`: `Circle is abstract; cannot be
   instantiated`.
2. Access gauntlet: drop `public` from `Rect.area()` and compile.
   **Observe:** `attempting to assign weaker access privileges; was public`
   - the interface decided the access level, not you.
3. Default conflict: build §8.4's `Duck` without the override, then with
   `Swimmer.super.move()` instead of `Flyer`'s.
   **Observe:** silent class → `inherits unrelated defaults` error →
   `swimming`; the class's own method always wins when you write it.
4. Constant leak: declare `int MAX = 1` in two interfaces, implement both in
   one class, and reference `MAX`.
   **Observe:** `reference to MAX is ambiguous` - then move both constants
   into a `final class Limits` and watch the error vanish.
5. Enum lab: add a fourth `Planet` to §8.6 and remove one `case` from the
   `switch`.
   **Observe:** the compiler demands the new constant - add it and the
   missing arm is reported by name; that is exhaustiveness working.
6. Composition swap: run §8.8's `Composed`, then give `Duck` a `Swimming`
   mover at runtime.
   **Observe:** the same object swims without a new class - behavior moved
   from the type to the field, and the test fake is now a one-method
   interface you can stub.
7. Sealed exhaustiveness: recreate §8.7's `Event`, write a `switch`
   expression with all three arms and no `default`, then add
   `record Tap(int x) implements Event` without updating the switch.
   **Observe:** `switch expression does not cover the possible input
   values` - the contract told the compiler exactly who may sign it.

## Questions

1. What exactly does an interface guarantee to code holding a reference to
   one? Name the implicit modifiers on interface methods, fields, and nested
   types, and the error you get for a package-private implementing method.
2. Why did Java add `default` methods? Describe the two legitimate uses,
   the conflict rule when two interfaces supply the same default, and how
   `Flyer.super.move()` differs from plain `super.move()`.
3. Interface fields are `public static final`. Why does that make constants
   in interfaces usually a smell, what collision does `implements` create,
   and where should constants live instead?
4. Enumerate five properties that make an enum safer than `int` constants or
   `String` codes. Why is `==` correct for enums but not for `Integer`, and
   what does an enum constructor's visibility have to do with it?
5. State the composition-over-inheritance argument from §8.8: what does the
   `Bird` hierarchy bundle wrongly, what does the `Mover` composition buy
   you (four concrete advantages), and when is inheritance still the right
   choice - the three tests?
6. Give the interface-versus-abstract-class decision table in your own
   words: which one supports multiple implementation, per-instance state,
   constructors, and cross-unrelated-class code sharing? What is the
   default starting point, and why?
7. What does `sealed` + `permits` add to an interface, what does
   `non-sealed` opt a hierarchy back into, and how does it change what a
   `switch` over the contract must prove?

## Answers

1. **The contract, and nothing else.** Methods are implicitly
   `public abstract` unless `default`/`static`/`private`, so an
   implementing method must be `public` - otherwise javac reports
   `attempting to assign weaker access privileges; was public`. Fields are
   `public static final` constants; nested types are implicitly `static`.
   The reference type limits what callers may see, while the object carries
   its full class - the same static-type/dynamic-object split as chapter
   07's dispatch.
2. **Because adding a method used to break every implementor.** Defaults
   serve as mixins (small capabilities like `logError`) and as API
   evolution (new operations with bodies, old classes keep compiling). When
   two defaults collide, the class must choose: its own method beats both,
   or it inherits unrelated defaults and javac refuses to pick. The
   qualified call `Flyer.super.move()` names the interface's body; bare
   `super.move()` would look for a superclass method, which an implementor
   does not have.
3. **There are no instances in an interface, so `final` fields can only be
   constants** - and `implements` imports every one into the class
   namespace. Two interfaces each declaring `MAX_RETRIES` give
   `reference to MAX is ambiguous` the moment the class references it, and
   the constant leaks to every implementor. Put constants in a dedicated
   `final class` with a private constructor, or model the set as an
   `enum` (§8.6).
4. **One instance per constant (so `==` is safe), private constructor (no
   accidental instances), real fields and constructors, methods and
   interfaces per constant, and `values()`/`valueOf()` for free.** `Integer`
   boxes - the cache only covers a small range (chapter 02), so `==` lies
   outside it - while `Planet.EARTH` is the only `EARTH` there will ever be.
   A private enum constructor is why `new Planet(...)` cannot compile, and
   why the set of constants cannot grow behind your back in a way
   `switch` fails to notice (it does notice - exhaustiveness).
5. **The hierarchy bundles every member into one decision:** if a `Penguin`
   is not a `FlyBird`, it also stops sharing `Bird`'s movement code, though
   it plainly is a bird - one axis of variation forces a subclass
   explosion. Composition buys independence (touch one new class per
   behavior), per-instance variation (two ducks differ), no leaky base
   class (`extends ArrayList` inherits internals forever), and testability
   (a one-method `Mover` is trivial to fake). Inheritance still wins when
   all three tests pass: it is a true `is-a`, every promise stays
   substitutable, and you own the hierarchy - otherwise wrap and delegate.
6. **Multiple implementation: interface. Per-instance state and
   constructors: abstract class. Cross-unrelated-class sharing: only the
   interface.** Shared code: both (`default` vs ordinary methods).
   Non-private helpers: abstract class naturally; interfaces only with
   `private` defaults. Start from the interface - it is additive (any
   number, `default` growth, implementable anywhere) - and spend your one
   `extends` slot only when subclasses genuinely share state or
   constructor logic (chapter 07's criterion).
7. **`sealed` closes the contract to a permitted set** (`permits Click,
   Key, Scroll`), so the compiler knows every legal implementor and a
   `switch` without `default` must cover all of them or fail to compile -
   `switch expression does not cover the possible input values` names the
   missing case. `non-sealed` reopens a branch for uncontrolled extension
   (plugin subtypes), and the compiler treats that branch as unknown -
   requiring a `default` or a wider check. It is the interface form of the
   sealed class hierarchy, covered fully in chapter 14.

## What you know now

- An interface guarantees a contract: every implementor has every method,
  the reference sees only the promise, and one class may sign many
  contracts - the answer to code sharing across unrelated types.
- Implicit modifiers: methods `public abstract`, fields `public static
  final`, nested types `static` - which is why implementing methods must be
  `public` and why interface "constants" usually belong elsewhere.
- `default` methods exist for mixins and API evolution; on a conflict the
  class decides, `X.super.m()` names the interface body, and `private`
  interface methods (Java 9+) let the contract refactor internally.
- `static` interface methods are not inherited; nested types and factories
  let an interface ship its own value types in one name.
- Enums are classes: one instance per constant (safe `==`), private
  constructors, real fields and methods, `implements` allowed, `extends`
  not - and `switch` over them can be exhaustive.
- `sealed` + `permits` closes a contract to known implementors (with
  `non-sealed` to reopen), giving the compiler the set it needs to prove a
  `switch` complete.
- Composition over inheritance: behavior as a field buys independence,
  per-instance variation, no leaky base class, and easy tests - while
  inheritance is right for a true, substitutable, self-owned `is-a`.
- Interfaces first, abstract classes only for shared state or constructor
  logic: the decision table from §8.9 is the chapter 07 payoff.

Next: exceptions and error handling - the hierarchy, try-with-resources,
and the difference between handling an error and swallowing it.
