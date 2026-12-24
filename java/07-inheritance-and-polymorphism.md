---
layout: default
title: Inheritance and polymorphism
parent: Java
nav_order: 7
---

# Inheritance and polymorphism

`extends` builds one class on top of another. The subclass inherits the
superclass's fields and methods, adds its own, and replaces the ones it
disagrees with. The replacement is **overriding**, and the rule that makes
it useful is dispatch: a method call runs the code of the object's actual
class, not the class named in the variable.

Two questions decide whether a hierarchy is trustworthy: *which code
actually runs, and is a subclass safe wherever the superclass is used?*
By the end you will know why a field read through a base-typed reference
prints the base value while the method next to it dispatches to the
subclass, why `super()` must be first, which `Object` methods you are
supposed to override together, and why `clone()` hands you a copy that is
not really a copy.

## 7.1 `extends`: one superclass, everything it promised

A subclass gets two things for free: the superclass's **state** (its
fields, each object still gets its own copies) and its **implementation**
(its methods, inherited and callable as if written here). It can add
fields, add methods, override methods, and nothing else:

```java
class Vehicle {
    String kind() { return "vehicle"; }
    String report() { return "I am a " + kind(); }
}

class Car extends Vehicle {
    int wheels = 4;

    @Override
    String kind() { return "car"; }

    int wheels() { return wheels; }
}

public class ExtendsDemo {
    public static void main(String[] args) {
        Car c = new Car();
        System.out.println(c.report());        // Output: I am a car
        System.out.println(c.wheels());        // Output: 4
        Vehicle v = c;
        System.out.println(v.kind());          // Output: car
        System.out.println(v instanceof Car);  // Output: true
        // System.out.println(v.wheels());     // error: cannot find symbol
                                               //   symbol: method wheels()
    }
}
```

Read `c.report()` carefully: `report()` was written in `Vehicle` and never
redefined in `Car`, yet it prints `I am a car` - inherited code calling an
overridden method, with `kind()` resolving to `Car`'s version. That
combination is the point: a base class writes the *shape* of an algorithm
once and subclasses supply the varying step. `v.wheels()` fails because
the reference's **static type** decides what you may see: `Vehicle` never
promised `wheels()`.

**Why Java allows only one superclass.** Suppose `class D extends B, C`
were legal. Three problems have no good answers:

- **Conflicting state.** If `B` and `C` both declare `int id`, which one
  does `d.id` name? Both? One silently?
- **The constructor question.** `new D()` must run `B()` and `C()` - in
  what order, when both have invariants?
- **The diamond.** If `B` and `C` both extend `A`, does `A`'s state exist
  once or twice, and which constructor initialized it? C++ answers with
  virtual inheritance and a pile of rules; Java answered differently:
  **exactly one class in the chain, one copy of every inherited field, one
  constructor path.**

Code sharing across *unrelated* classes therefore moves to interfaces -
many of them, with `default` methods and no state (chapter 08). One
`extends` slot is a scarce resource: spend it on a true "is-a with shared
state", not on convenience reuse.

## 7.2 `super()` and the constructor chain

Constructors are not inherited, so a subclass constructor must explicitly
chain upward. `super(...)` calls the superclass constructor;
`this(...)` delegates to another constructor of the same class. Both must
be the **first statement** - and a constructor may start with exactly one
of them:

```java
class Account {
    private final String owner;

    Account() { this("anonymous"); }

    Account(String owner) {
        this.owner = owner;
        System.out.println("Account: " + owner);
    }
}

class Savings extends Account {
    private final double rate;

    Savings() { this("anonymous", 0.5); }

    Savings(String owner, double rate) {
        super(owner);                 // must be the first statement
        this.rate = rate;
        System.out.println("Savings: " + rate);
    }

    double rate() { return rate; }

    public static void main(String[] args) {
        Savings s = new Savings("ann", 2.5);
        System.out.println(s.rate());
        // Output: Account: ann
        //         Savings: 2.5
        //         2.5
    }
}
```

The rules, and the reasons behind them:

1. **If you write no `super(...)` and no `this(...)`, javac inserts
   `super()`.** So a superclass whose only constructors take arguments
   forces you to write the call: `constructor Account in class Account
   cannot be applied to given types` means the implicit no-arg call has
   nothing to call.
2. **`this(...)` and `super(...)` cannot both be first**, and neither can
   appear later - `super must be first statement`. A constructor either
   starts a chain or delegates into one; allowing both would run the
   superclass twice or not at all.
3. **You cannot touch `this` before `super()`:**
   `cannot reference this before supertype constructor has been called`.
   The object is built top-down - the `Account` half must be a working
   `Account` before `Savings` adds anything. Releasing `this` earlier
   would let code observe an object whose superclass fields are still
   `null`.
4. **Order of events for `new Savings(...)`:** fields are zero-filled;
   `super(owner)` runs the whole `Account` chain; then `Savings`' field
   initializers run; then the constructor body. This is why §6.2's trap
   exists: an overridden method called from `Account`'s constructor runs
   *before* `Savings`' fields are initialized.

```java
class Gearbox {
    Gearbox() { configure(); }              // calls an overridable method
    void configure() { System.out.println("base"); }
}

class AutoBox extends Gearbox {
    private String mode = "auto";
    @Override
    void configure() { System.out.println("mode=" + mode); }

    public static void main(String[] args) {
        new AutoBox();
        // Output: mode=null
    }
}
```

The base constructor runs first, `configure()` dispatches to `AutoBox`,
and `AutoBox.mode` is still `null` - its initializer runs two steps later.
The rule that keeps you out of this: constructors assign and validate;
they never call overridable methods and never publish `this`. Do the
wiring in a static factory after `new` has returned.

## 7.3 Fields are hidden, methods are overridden

This is the gotcha that bites everyone. **Fields are not polymorphic.**
A field read is resolved at compile time from the reference's static
type; a method call is resolved at runtime from the object's actual type:

```java
class Base {
    int x = 1;
    int read() { return x; }
}

class Derived extends Base {
    int x = 2;                     // hides Base.x, does not override it
    @Override
    int read() { return x; }
}

public class Hiding {
    public static void main(String[] args) {
        Derived d = new Derived();
        Base b = d;
        System.out.println(d.x);       // Output: 2
        System.out.println(b.x);       // Output: 1  <-- the surprise
        System.out.println(d.read());  // Output: 2
        System.out.println(b.read());  // Output: 2  <-- methods differ
    }
}
```

`b.x` prints `1`. Both fields exist in the same object - two slots, same
name - and `b.x` names the `Base` one because `Base` is the static type of
`b`. Meanwhile `b.read()` prints `2`, because it dispatches to `Derived`,
which reads `Derived.x`. Same object, two different resolution rules;
`super.x` inside `Derived` reaches the hidden field explicitly.

Why don't fields dispatch? Fields are data, not behavior: every field
access would need a runtime lookup, `final` fields could no longer be
trusted for safe publication, and a private field would stop being
private the moment a subclass declared the same name. So Java picked one
rule: **fields belong to the class that declares them; methods belong to
the object.** The consequence: never expose state that subclasses need
to vary - expose a method and override that. And since visibility follows
the static type, a base-typed reference sees only base members:
`b.wheels()` does not compile even when the object is a `Car`. `static`
methods are hidden rather than overridden for the same reason - no
`this` exists, so there is nothing to dispatch on.

## 7.4 `@Override`, covariant returns, and the override rules

An override must match the superclass method **exactly** in name and
parameter list; the return type may *narrow* (a **covariant return**), and
access and `throws` may only widen or stay put:

```java
class Shape {
    public Shape self() { return this; }
    public String draw() { return "shape"; }
    public String name() { return "shape"; }
    public final String freeze() { return "frozen"; }
}

class Circle extends Shape {
    @Override public Circle self() { return this; }   // covariant return: legal
    @Override public String draw() { return "circle"; }

    // @Override public String freeze() { return "cold"; }
    //   error: freeze() in Shape cannot be overridden

    // @Override protected String name() { return "circle"; }
    //   error: attempting to assign weaker access privileges; was public
}

// class Typo extends Shape {
//     @Override public String draW() { return "x"; }
//     // error: method does not override or implement a method from a supertype
// }

public class OverrideRules {
    public static void main(String[] args) {
        Shape s = new Circle();
        System.out.println(s.draw());    // Output: circle
        System.out.println(s.self());    // Output: Circle@...  (a Circle)
        System.out.println(s.freeze());  // Output: frozen
    }
}
```

Four rules, each with a reason:

- **`@Override` on every override.** With it, a typo like `draW` or a
  changed parameter type is a compile error. Without it, you have
  silently written an *overload* - a new method nothing ever calls
  through a base-typed reference. The program runs, the base behavior
  appears, and the bug hides. This is the cheapest habit in Java.
- **Covariant returns are allowed because a subclass *is* the
  superclass.** `Circle` satisfies every promise `Shape.self()` made and
  returns more, so `Shape`-typed callers still work and `Circle`-typed
  callers get the precise type. javac generates a bridge method so the
  JVM's signature rules still line up.
- **Access may widen, never narrow.** Overriding a `protected` method as
  `public` is fine; going the other way - base `public`, override
  `protected` - is `attempting to assign weaker access privileges; was
  public`. Code that compiled against `Shape` may legally call `draw()`
  on any `Shape` - if your override narrowed it, that call fails at
  runtime.
- **Checked exceptions may narrow, never widen.** The rule and its error
  are spelled out in chapter 06; callers of the base type only agreed to
  handle what the base declared.

**`final` closes a method or a class.** `final String freeze()` means
subclasses inherit this exact behavior - `cannot override final method`
if they try. `final class` means no subclass at all (`String`, `Integer`,
`LocalDate`). Use `final` when a method maintains an invariant subclass
code could break, or when equality and immutability assumptions would not
survive a subclass adding mutable state. `private` methods are not
inherited, so nothing can override them.

## 7.5 Abstract classes: shared state plus shared code

An **abstract class** cannot be instantiated and may contain abstract
methods - declarations with no body that subclasses must fill in:

```java
abstract class Gate {
    private int opened = 0;                    // shared state, one copy per gate

    abstract boolean allow(String who);        // the step subclasses decide

    boolean enter(String who) {                // shared code, written once
        if (allow(who)) {
            opened++;
            return true;
        }
        return false;
    }

    int openedCount() { return opened; }
}

class FreeGate extends Gate {
    @Override boolean allow(String who) { return true; }
}

class StaffGate extends Gate {
    private final String staff;
    StaffGate(String staff) { this.staff = staff; }
    @Override boolean allow(String who) { return who.equals(staff); }
}

public class AbstractDemo {
    public static void main(String[] args) {
        Gate g = new StaffGate("ann");
        System.out.println(g.enter("bob"));     // Output: false
        System.out.println(g.enter("ann"));     // Output: true
        System.out.println(g.openedCount());    // Output: 1
        // new Gate();
        //   error: Gate is abstract; cannot be instantiated
    }
}
```

`Gate` is useful precisely because it is incomplete: `enter` is written
once and inherited by every subclass, while `allow` forces each subclass
to commit to a decision. An abstract class is also a **partial class** -
it can hold private fields, constructors, and private helpers.

**When an abstract class beats an interface.** You need three things an
interface cannot give you: **per-instance private state** (an interface
has only `public static final` constants), **constructors** (it builds
nothing), and **non-public access** for shared helpers. If subclasses
share *state and code*, an abstract base class is the right tool. If they
share only a contract, an interface lets them keep their own `extends`
slot. The `default` method story is in
[chapter 08](08-interfaces-and-composition.md). The cost is real: an
abstract base spends your one inheritance slot, so it must earn it with
shared state or shared code, not one duplicated helper.

## 7.6 Substitutability: why Square and Rectangle fight

The **Liskov substitution principle** says a subtype must keep every
promise its supertype made: wherever a `Rectangle` is expected, a
`Square` must behave like one - not "like one, except for the parts I
overrode". A classic violation in one paragraph: `Rectangle` promises that
setting the width leaves the height alone; `Square` inherits both setters
and, to stay square, makes `setW` also change the height. A caller holding
a `Rectangle` reference now runs `setW(5); setH(3);` expecting area 15,
gets 9, and blames its own arithmetic. Nothing in the type system stops
this - `Square` *is-a* `Rectangle` by every mechanical test - which is
why the principle is a behavioral promise rather than a syntax rule.

```java
class Rectangle {
    int w = 2, h = 3;
    void setW(int w) { this.w = w; }
    void setH(int h) { this.h = h; }
    int area() { return w * h; }
}

class Square extends Rectangle {
    @Override void setW(int w) { super.setW(w); super.setH(w); }
    @Override void setH(int h) { super.setH(h); super.setW(h); }
}

public class Liskov {
    public static void main(String[] args) {
        Rectangle r = new Square();
        r.setW(5);
        r.setH(3);
        System.out.println(r.area());     // Output: 9   (caller expected 15)
    }
}
```

Practical defenses: keep supertype contracts small and precise (an
interface of two verbs is easier to honor than a base class of ten), make
value types `final` so nobody can specialize them, and prefer immutable
objects - a type that cannot change cannot break a promise about how it
changes.

## 7.7 Polymorphic dispatch: which `run` executes

A method call is resolved in two phases, and mixing them up causes most
"wrong method ran" confusion. **Phase one, compile time:** javac picks the
method *signature* from the static types of the receiver and arguments -
that is where overloading is decided (§6.5). **Phase two, runtime:** the
JVM looks up the implementation in the object's actual class:

```java
class Runner {
    String run() { return "Runner.run"; }
}

class Sprinter extends Runner {
    @Override String run() { return "Sprinter.run"; }
}

class Relay extends Runner {
    @Override String run() { return "Relay.run"; }
    String run(Runner leg) { return "Relay.run(" + leg.run() + ")"; }
}

public class Dispatch {
    public static void main(String[] args) {
        Runner r = new Sprinter();
        System.out.println(r.run());                 // Output: Sprinter.run

        Relay relay = new Relay();
        System.out.println(relay.run(r));            // Output: Relay.run(Sprinter.run)

        Runner r2 = new Relay();
        System.out.println(r2.run());                // Output: Relay.run
        // System.out.println(r2.run(r));            // error: method run in class Relay
        //                                            //       cannot be applied to given types
    }
}
```

Walk the three lines:

1. `r.run()` - phase one sees `Runner.run()` (the only `run()` visible on
   `Runner`), phase two finds a `Sprinter` and executes its override.
   Dispatch follows the object, not the reference.
2. `relay.run(r)` - phase one picks the *overload* `run(Runner)` from the
   static type `Relay`; inside it, `leg.run()` dispatches on `leg`'s
   runtime type. Overload chosen by the compiler, implementation chosen
   by the object - in one expression.
3. `r2.run()` - the object is a `Relay`, so `Relay.run` runs; and
   `r2.run(r)` does not compile, because the static type `Runner` has no
   such overload. Phase one only ever consults static types.

What is **not** polymorphic: `private` methods (not inherited, so no
override exists), `static` methods (hidden, selected statically),
`final` methods (the compiler forbids overriding), and constructors (each
runs its own chain, §7.2). The rest is a per-class method table: the
compiler picks the slot by signature, the runtime reads the
implementation from the object's class, and the JIT inlines that lookup
when a call site sees one type almost always - polymorphism costs nothing
until you actually mix types.

## 7.8 The `Object` methods you are supposed to override together

Every class inherits five useful members from `Object`. The defaults are
identity-based; overriding them well is most of what makes a class usable
in collections and logs.

**`equals` and `hashCode` - override both or neither.** The contract is
reflexive, symmetric, transitive, consistent while the relevant fields do
not change, never equal to `null`; and equal objects must hash equally.
`HashMap` picks a bucket from `hashCode` and only then consults `equals`,
so one without the other gives lookups that return `null` for keys you
just stored. The full walkthrough is in
[chapter 06](06-objects-and-classes.md); the trap specific to
inheritance is **symmetry across a hierarchy**:

```java
class Person {
    final String name;
    Person(String name) { this.name = name; }

    @Override public boolean equals(Object o) {
        if (!(o instanceof Person p)) return false;
        return name.equals(p.name);
    }
    @Override public int hashCode() { return name.hashCode(); }
}

class Employee extends Person {
    final int badge;
    Employee(String name, int badge) { super(name); this.badge = badge; }

    @Override public boolean equals(Object o) {
        if (!(o instanceof Employee e)) return false;
        return badge == e.badge && name.equals(e.name);
    }
    @Override public int hashCode() { return name.hashCode() * 31 + badge; }
}

public class EqualitySymmetry {
    public static void main(String[] args) {
        Person p = new Person("ann");
        Employee e = new Employee("ann", 7);
        System.out.println(p.equals(e));    // Output: true
        System.out.println(e.equals(p));    // Output: false
    }
}
```

`Person.equals` accepts anything named `ann`; `Employee.equals` demands
a badge, so the pair is asymmetric and `HashSet` may hold both - or drop
one - depending on insertion order. Three fixes: compare with `getClass()`
in the base `equals` (`o.getClass() == getClass()`) so base and subclass
objects are never equal; make the value class `final`; or use the
`canEqual` pattern - ask the other object whether it participates. The
lazy `super.equals(o) && extraField` has the same hole whenever the
subclass widens what it accepts.

**`toString`.** The default is `Money@1b6d3586`. Override it on anything
you print: that is what turns a stack trace or
`System.out.println(order)` into information instead of a hex address.

**`clone` is broken - do not use it.** It copies the object's fields, and
a reference field is copied as a reference, so nested objects stay
shared:

```java
class Sheet implements Cloneable {
    int[] values = {1, 2, 3};

    @Override protected Sheet clone() {
        try {
            return (Sheet) super.clone();
        } catch (CloneNotSupportedException e) {
            throw new AssertionError(e);      // impossible: we are Cloneable
        }
    }

    public static void main(String[] args) {
        Sheet a = new Sheet();
        Sheet b = a.clone();
        b.values[0] = 99;
        System.out.println(java.util.Arrays.toString(a.values));  // Output: [99, 2, 3]
        System.out.println(java.util.Arrays.toString(b.values));  // Output: [99, 2, 3]
    }
}
```

`b` looks like a fresh sheet and edits `a`'s array - arrays are objects,
so copying the field copied the pointer (the copy rules from
[chapter 05](05-arrays-and-strings.md) apply: `values.clone()` would
have copied the elements). Two more reasons to skip it: `Cloneable` is
an empty marker interface, and the method is `protected` and throws a
checked exception. Prefer a **copy constructor** (`new Sheet(other)`) or
a **static factory** (`Sheet.copyOf(other)`) where every mutable field is
copied explicitly - the copying code is visible, and subclasses must go
through it.

**`getClass()` versus `instanceof`.** `getClass()` is `final` in `Object`
- nobody can fake it - while `instanceof` accepts any subclass. For a
`final` class (`String`, `Integer`) the two answers are identical, so
plain `instanceof` is enough and null-safe. For an extensible hierarchy,
`getClass()` is what keeps `equals` symmetric (above), while `instanceof`
is what pattern matching wants.

## 7.9 `instanceof` and pattern matching

The old idiom tests, then casts, then hopes the two stay in sync:

```java
public class TypeChecks {
    static String describe(Object o) {
        // the pre-pattern way: two statements that must agree
        if (o instanceof String) {
            String s = (String) o;
            return "text of length " + s.length();
        }

        // the pattern way: one test, one binding
        if (o instanceof String s) {
            return "text of length " + s.length();   // s is in scope here
        }
        if (o instanceof Integer i && i > 100) {
            return "big number " + i;                // guarded pattern
        }
        if (o instanceof int[] a) {
            return "array of " + a.length;           // arrays work too
        }
        return "something else";
    }

    public static void main(String[] args) {
        System.out.println(describe("hello"));   // Output: text of length 5
        System.out.println(describe(250));       // Output: big number 250
        System.out.println(describe(new int[3]));// Output: array of 3
        System.out.println(describe(null));      // Output: something else
    }
}
```

Rules that matter:

- **The variable is scoped to the true branch** - flow scoping. Writing
  `return s;` after the `if` gives `cannot find symbol`, because on that
  path the test may have failed.
- **`null` fails the test** instead of throwing: `o instanceof String s`
  is simply `false` when `o` is `null`, and `s` never binds.
- **Guards go in the condition:** `instanceof Integer i && i > 100`.
- **Generics are erased:** `o instanceof List<String>` will not compile.
  Test the raw shape (`instanceof List<?> l`) and check elements another
  way.

The old chain of `instanceof`-then-cast blocks also gets replaced, at
scale, by a pattern `switch`. Java 21 made it a standard feature; the
preview history, `when` guards, and how exhaustiveness is proven over a
sealed hierarchy are in [chapter 14](14-modern-java-features.md):

```java
static String kind(Object obj) {
    return switch (obj) {
        case Integer i when i % 2 == 0 -> "even int " + i;
        case Integer i                 -> "odd int " + i;
        case String s                  -> "text of length " + s.length();
        case null                      -> "nothing";
        default                        -> "other";
    };
}
```

`case null` is legal here - pattern switches handle `null` instead of
throwing like the classic `switch` (§4.3). With a sealed hierarchy the
compiler can name every remaining subtype, the `default` arm becomes
optional, and a missing case is a compile error instead of a
`ClassCastException` six weeks later.

## Where this shows up in real projects

1. **Framework base classes** - `HttpServlet`, Spring's
   `AbstractController`, Android's `Activity`: you override `doGet` or
   `onCreate`, the framework calls it from code it wrote. Every hook
   method is §7.7 dispatch in production.
2. **Template methods** - a base class writes the algorithm
   (`enter` -> `allow` -> count) and subclasses fill one varying step.
3. **Domain type hierarchies** - `Payment` with `CardPayment`,
   `BankTransfer`, `InvoiceCredit`: one `charge()` signature, three
   behaviors, dispatch at the call site.
4. **Value types as map keys** - `equals`/`hashCode` overridden together
   (chapter 06), often in `final` classes so no subclass can break the
   symmetry.
5. **Logging** - a decent `toString` on every entity is what makes log
   lines and test failure messages readable.
6. **`instanceof` chains in parsers and visitors** - replaced one block
   at a time by pattern matching, then by an exhaustive `switch`.
7. **`Object` defaults leaking** - a DTO that never overrode `equals`
   showing up as three "different" objects in a `HashSet`.
8. **Test fixtures** - mock frameworks subclass your classes and
   override methods; a `final` class or method is where they stop
   working.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `b.x` prints the base value while `d.x` prints the subclass value | Fields are hidden, not overridden - field reads resolve from the static type | Expose state through a method and override that method |
| `method does not override or implement a method from a supertype` | `@Override` found a mismatched signature: typo'd name or changed parameter type | Fix the signature and keep `@Override` on every override |
| The override silently never runs - the base behavior appears instead | No `@Override`, so the method is a new overload (e.g. `equals(Money)`) | Add `@Override`; the mistake then fails at compile time |
| `attempting to assign weaker access privileges; was public` | The override narrowed the access modifier | Keep the same access or widen it - never narrow |
| `overriding method does not throw ...` | The override added a checked exception the superclass never declared | Narrow the `throws`, or catch the exception before it escapes |
| A subclass field prints `null` inside a base constructor | The base constructor called an overridable method before subclass field initializers ran | Never call overridable methods from constructors; wire up in a static factory |
| `Gate is abstract; cannot be instantiated` | `new` on an abstract class - its abstract methods have no implementation | Subclass it, or make the class concrete |
| Two "equal" objects behave differently in a `HashSet` across a hierarchy | `equals` is asymmetric: the base accepts subclasses, the subclass demands extra fields | `getClass()` check, a `final` value class, or the `canEqual` pattern |
| Editing `b.values[0]` changed the original object | `clone()` copied the reference field, so both objects share one array | Copy constructor with `values.clone()` per array field |
| `ClassCastException` after a new subclass was added | A chain of `instanceof`-and-cast checks has a hole for the new type | Pattern matching, and an exhaustive `switch` over a sealed hierarchy |

## Practice

Work these in one file, breaking each on purpose before fixing it.

1. Build §7.1's `Vehicle`/`Car`, call `v.wheels()` through the `Vehicle`
   reference, then delete `@Override` from `Car.kind()`.
   **Observe:** `v.wheels()` fails with `cannot find symbol` - visibility
   follows the static type - and without `@Override` the code still runs
   and still prints `car`, which is why the annotation is not optional.
2. Constructor chain lab: add a printing field initializer to `Savings`
   in §7.2, then move `super(owner)` to the second line and compile.
   **Observe:** javac reports `super must be first statement`; in order,
   the output is `Account` first, then `Savings` - the base half of the
   object is always built first.
3. Field hiding: reproduce §7.3, add `System.out.println(super.x)`
   inside `Derived.read()`, and print `new Base().x`.
   **Observe:** `b.x` stays `1` no matter what you do to `d.x` - two
   fields live in one object and each read picks by static type.
4. Override gauntlet: in §7.4 change `draw()` to `protected`, change
   `self()` to return `Object`, add `throws Exception` to `draw()`, and
   try to override `freeze()`.
   **Observe:** four different compile errors - weaker access, bad
   return type, wider `throws`, and a `final` method - each naming the
   rule you broke.
5. Symmetry break: run §7.8's `EqualitySymmetry`, then change
   `Person.equals` to a `getClass()` check and repeat.
   **Observe:** as written the pair prints `true` then `false`; with the
   `getClass()` check both directions print `false` - asymmetric in the
   safe direction, and no `HashSet` surprises.
6. Shallow copy: run §7.8's `Sheet`, then rewrite `clone` as a copy
   constructor that assigns `this.values = other.values.clone();`.
   **Observe:** the `clone` version prints `[99, 2, 3]` twice - one array
   shared - while the copy constructor keeps the original at `[1, 2, 3]`.
7. Pattern matching: rewrite §7.9's `describe` as a `switch` expression,
   delete the `default` arm, and add `case Person p when ...`.
   **Observe:** `default` can only go when the selector type is
   enumerable, `when` guards filter inside a case, and `case null` prints
   instead of throwing.

## Questions

1. What does a subclass inherit, and what does it *not* inherit? Why
   does Java allow only one superclass - name the three problems
   multiple class inheritance creates - and where does code sharing
   across unrelated classes go instead?
2. State the constructor chain rules for `super(...)` and `this(...)`.
   Why must `super()` be first, why can you not reference `this` before
   it, and what does javac print when the superclass has no no-arg
   constructor?
3. In §7.3, `b.x` prints `1` while `b.read()` prints `2` for the same
   object. Explain the two resolution rules involved, why fields were
   designed not to dispatch, and how `super.x` changes what you see.
4. What does `@Override` catch that omitting it does not? Give the rules
   for covariant returns, access modifiers, and checked exceptions when
   overriding, plus javac's errors for a narrowed access modifier and a
   `final` method.
5. When does an abstract class beat an interface? Name the three things
   an interface cannot provide, what `new Gate()` on an abstract class
   reports, and the cost of spending your one `extends` slot.
6. Walk through §7.7 line by line: which `run()` executes for `r`,
   `relay.run(r)`, and `r2.run()`, and which phase - compile time or
   runtime - decides the signature versus the implementation? Name four
   members that are never polymorphic.
7. List the five `Object` methods worth overriding and the contract
   `equals`/`hashCode` must keep together. Why can subclass `equals`
   break symmetry, why is `clone()` shallow, and what replaces it? How
   does `if (o instanceof String s)` differ from test-then-cast?

## Answers

1. **Every non-private field and method comes along** - its own copies
   of the state plus the implementation - while constructors, `private`
   members, and hidden members do not. Multiple inheritance would mean
   conflicting fields (which `id` wins?), constructor order (which
   `super()` first?), and the diamond (does `A`'s state exist once?).
   Java chose one superclass per class; sharing across unrelated classes
   goes to interfaces with `default` methods (chapter 08).
2. **Either `super(...)` or `this(...)`, first, never both.** Write
   neither and javac inserts `super()` - so a superclass with only
   argumented constructors forces `constructor Account in class Account
   cannot be applied to given types`. First position gives `super must be
   first statement`; touching `this` earlier gives `cannot reference this
   before supertype constructor has been called` - the object is built
   top-down, and releasing `this` would expose superclass fields still
   `null`. It also explains §7.2: an overridden method called from a base
   constructor runs before subclass field initializers.
3. **Fields resolve statically, methods dispatch dynamically.** `b.x`
   names `Base.x` (prints `1`) because `Base` is the static type;
   `b.read()` is a virtual call that lands in `Derived.read()` and reads
   `Derived.x` (prints `2`). Fields are data: virtual reads would need a
   runtime lookup, weaken `final`-field guarantees, and break
   encapsulation when a subclass repeats the name. `super.x` inside
   `Derived` reaches the hidden field explicitly.
4. **`@Override` makes a typo a compile error**; without it the
   "override" is a new overload and the base behavior silently runs.
   Return types may narrow (covariant), access may only widen
   (`attempting to assign weaker access privileges; was public`),
   checked exceptions may only narrow (`overriding method does not throw
   ...`), and a `final` method reports `cannot override final method`.
5. **When subclasses share state *and* code.** An interface has no
   per-instance private state (only `public static final` constants), no
   constructors, no non-public helpers; an abstract class has all three -
   hence `Gate`'s `opened` field and its shared `enter`. `new Gate()`
   reports `Gate is abstract; cannot be instantiated`, and `extends` has
   one slot per class, so the base must earn it with genuine shared state
   or code.
6. **Phase one (compile time) picks the signature from static types;
   phase two (runtime) picks the implementation from the object's
   class.** `r.run()` picks `Runner.run()`'s slot but executes
   `Sprinter.run`; `relay.run(r)` picks the overload `run(Runner)`
   statically and `leg.run()` dispatches on `leg`; `r2.run()` runs
   `Relay.run`, while `r2.run(r)` does not compile. Never polymorphic:
   `private` methods, `static` methods (hidden, not overridden), `final`
   methods, and constructors.
7. **`equals`, `hashCode`, `toString`, `clone`, `getClass`.**
   `equals`/`hashCode` are one contract - reflexive, symmetric,
   transitive, consistent, never `null`, equal objects hashing equally -
   or `HashMap` returns `null` for keys you just stored (chapter 06).
   Subclass `equals` breaks symmetry when the base accepts any `Person`
   and the subclass demands extra fields; fix with `getClass()`, a
   `final` value class, or `canEqual`. `clone()` copies references, so
   nested arrays stay shared (chapter 05) - prefer a copy constructor or
   factory. `if (o instanceof String s)` binds and tests in one
   statement, scoped to the true branch and `false` for `null` - the
   shape an exhaustive `switch` pattern generalizes (chapter 14).

## What you know now

- `extends` gives a subclass the superclass's state and implementation;
  one superclass per class - conflicting fields, constructor order, and
  the diamond are the three problems Java refuses to solve.
- The constructor chain: `super(...)` or `this(...)` first, javac inserts
  `super()`, `this` is off-limits until the superclass half exists, and
  base constructors run before subclass field initializers.
- Fields are hidden (static resolution: `b.x` vs `b.read()`), methods are
  overridden (runtime dispatch) - so varying state must be exposed
  through a method.
- `@Override` catches signature typos; covariant returns are legal;
  access and checked exceptions may widen but never narrow; `final`
  closes a method or a class.
- Abstract classes hold shared private state, constructors, and shared
  code - what interfaces cannot - and Liskov's rule says a subtype keeps
  every behavioral promise its supertype made.
- Dispatch has two phases: signatures from static types at compile time,
  implementation from the object's class at runtime; `private`, `static`,
  `final`, and constructors opt out.
- The `Object` set: `equals`/`hashCode` as one contract (watch subclass
  symmetry), `toString` for logs, `clone` as a shallow copy replaced by a
  copy constructor, `getClass()` versus `instanceof` for final classes.
- Pattern matching: `if (o instanceof String s)` binds and tests in one
  step with flow-scoped variables; pattern `switch` (chapter 14) replaces
  long `instanceof` chains with compiler-proven exhaustiveness.

Next: Interfaces and composition - contracts without a base class, and
the `default` methods that changed what a Java interface can hold.
