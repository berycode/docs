---
layout: default
title: Objects and classes
parent: Java
nav_order: 6
---

# Objects and classes

A class is a blueprint; an object is one thing built from it. Fields hold
the state, methods hold the behavior, constructors are the only way an
object comes into existence. Everything else in this chapter - `static`,
overloading, access modifiers, encapsulation - is a rule about who may see
what, and when it gets set.

Two questions decide whether your objects are trustworthy: *what runs
first, and who can reach in?* This chapter answers both. By the end you
will know why `reassign(param)` cannot touch the caller, why a base
constructor sees a subclass's fields as `null`, and how one getter can
hand a mutator the keys to your object.

## 6.1 Fields and methods: the two halves of a class

A **field** is a variable declared in the class body. It belongs to each
instance (or, with `static`, to the class) and survives as long as the
object does. A **local variable** lives inside one method and dies when the
method returns. The difference shows up in scope, lifetime, and defaults:

```java
public class BankAccount {
    private String owner;        // reference field - JVM default null
    private double balance;      // primitive field - JVM default 0.0
    private boolean active;      // default false
    private int retries = 3;     // explicit initialization, not a default

    void report() {
        System.out.println("owner=" + owner);
        System.out.println("balance=" + balance);
        System.out.println("active=" + active);
        System.out.println("retries=" + retries);

        int local;
        // System.out.println(local);   // error: variable local might not
                                        //        have been initialized
    }

    public static void main(String[] args) {
        new BankAccount().report();
        // Output: owner=null
        //         balance=0.0
        //         active=false
        //         retries=3
    }
}
```

**Fields are zero-filled; locals are not.** Field storage is allocated in
bulk and filled with zeroes so no program ever reads another program's
stale bytes - the same guarantee arrays get (§5.2). Locals get no fill:
javac's definite-assignment analysis (§4.9) proves a local was assigned
before every read and refuses the rest. One is filled at runtime for
safety; the other is proven at compile time.

The defaults are chapter 05's: `0`, `0.0`, `false`, `'\u0000'`, and
**`null` for every reference type**. That last row is why fresh objects
throw `NullPointerException` - a field you never set is not `""`, it is
nothing at all. Prefer an explicit initializer whenever zero is not the
right starting value.

A **method** is `returnType name(parameters) { ... }`. Instance methods get
an implicit `this` and can touch every field of it. `void` means no
`return` value; any other return type needs a `return` on every path.

```java
public class Counter {
    private int count = 0;

    void bump() { count++; }
    int value() { return count; }

    public static void main(String[] args) {
        Counter a = new Counter();
        Counter b = new Counter();
        a.bump(); a.bump();
        b.bump();
        System.out.println(a.value() + " / " + b.value());   // Output: 2 / 1
    }
}
```

`a` and `b` are two references to two objects with two separate `count`
fields. Calling `a.bump()` cannot touch `b` - that isolation is the whole
point of instances.

## 6.2 Constructors, `this(...)`, and the order everything runs

A constructor has the class's name and **no return type**. It runs right
after the object's memory is allocated, and it is where invariants get
established:

```java
public class Point {
    private double x;
    private double y;
    private String label = "point";     // field initializer

    public Point() { this(0, 0, "origin"); }          // delegates
    public Point(double x, double y) { this(x, y, "point"); }
    public Point(double x, double y, String label) {  // end of the chain
        this.x = x;
        this.y = y;
        this.label = label;
    }

    @Override
    public String toString() {
        return label + "(" + x + ", " + y + ")";
    }

    public static void main(String[] args) {
        System.out.println(new Point());        // Output: origin(0.0, 0.0)
        System.out.println(new Point(3, 4));    // Output: point(3.0, 4.0)
        System.out.println(new Point(1, 2, "p")); // Output: p(1.0, 2.0)
    }
}
```

Four rules, worth knowing precisely:

1. **Write no constructor and the compiler adds a public no-arg one**
   that calls `super()` and runs your initializers. Write *any*
   constructor and that gift stops - `new Point()` then fails with
   `constructor Point in class Point cannot be applied to given types`.
   Frameworks that call the no-arg constructor reflectively (serializers,
   many ORMs) need you to declare it yourself.
2. **`this(...)` delegates** to another constructor of the same class. It
   must be the *first* statement, and a constructor starts with either
   `this(...)` or `super(...)`, never both. One place for validation
   instead of four.
3. **`super()` is implied.** If your first line is neither `super(...)`
   nor `this(...)`, javac inserts `super()`. That is why extending a class
   whose only constructors take arguments forces you to write `super(x)`.
4. **Order of initialization, exactly:** (a) static fields and static
   blocks, top to bottom, when the class loads (§6.4); (b) instance
   fields and instance `{ }` blocks, top to bottom; (c) the constructor
   body. Field initializers are hidden constructor code at the top of
   every constructor.

```java
public class InitOrder {
    private String phase = note("field initializer, top");

    private String note(String s) {
        System.out.println(s);
        return s;
    }

    private InitOrder() {
        System.out.println("constructor body sees phase=" + phase);
    }

    public static void main(String[] args) {
        new InitOrder();
        // Output: field initializer, top
        //         constructor body sees phase=field initializer
    }
}
```

Field initializers run **before** the first line of the constructor body,
every time, in declaration order. A `this(...)`-delegating constructor runs
them once, at the end of the chain - never twice.

**The `this`-escaping trap.** A constructor can leak `this` before the
object is finished, and an override invoked at that moment reads fields
that are not initialized yet:

```java
class Base {
    Base() { describe(); }                    // calls an overridable method
    void describe() { System.out.println("Base"); }
}

class Sub extends Base {
    private String tag = "ready";
    @Override
    void describe() { System.out.println("tag=" + tag); }
}

public class EscapingThis {
    public static void main(String[] args) {
        new Sub();
        // Output: tag=null
    }
}
```

`Base`'s constructor runs before `Sub`'s field initializers, so
`describe` - dispatched to `Sub` - prints `null` for a field the next line
sets to `"ready"`. The same escape happens when a constructor passes
`this` to a collection or publishes the object to another thread. The
rule: constructors validate and assign, never call overridable methods,
never publish `this`. Do the wiring in a static factory (§6.8) after `new`
has returned a complete object.

## 6.3 Parameters are pass-by-value - of the reference

Java has one parameter rule: **the argument's value is copied into the
parameter**. For primitives the value is the number; for references the
value is the reference - a one-word copy of the pointer, not of the object.
That fact explains both behaviors people mix up:

```java
public class Params {
    static void reassign(StringBuilder sb) {
        sb = new StringBuilder("replaced");   // writes the local copy only
    }
    static void append(StringBuilder sb) {
        sb.append("!");                       // writes through to the shared object
    }
    static void bump(int n) {
        n++;                                  // locals are always copies
    }

    public static void main(String[] args) {
        StringBuilder sb = new StringBuilder("hi");
        reassign(sb);
        System.out.println(sb);               // Output: hi
        append(sb);
        System.out.println(sb);               // Output: hi!
        int x = 1;
        bump(x);
        System.out.println(x);                // Output: 1
    }
}
```

- **`reassign` does nothing to the caller.** `sb = new ...` rebinds the
  *parameter* - a local variable initialized from the argument. The
  caller's `sb` still points at the old object. Nothing in Java can
  rebind your variable from the outside; not arrays, not strings, not
  objects.
- **`append` changes the caller's data.** The copied reference names the
  *same* `StringBuilder`, so `sb.append("!")` mutates the one object both
  variables point at. Passing a reference shares the object; it does not
  share the variable.

Why copy instead of passing by reference? Because a callee that could
re-point your variable makes reasoning local impossible - every call would
need auditing for "did it change my variable, or my data?" The cure for
`reassign`-shaped code: return the new value and assign it at the call
site - `sb = build(sb);` - or design the type so mutation is not needed
(§6.8).

## 6.4 `static`: one copy per class, initialized on class load

`static` members belong to the class, not to any instance. One copy,
shared by every object, and no `this` to go with it:

```java
public class Registry {
    private static int created = 0;          // shared by all instances
    static { System.out.println("block 1"); }

    private static int factor = init();       // static fields run in order
    static { System.out.println("block 2, factor=" + factor); }

    private static int init() {
        System.out.println("init()");
        return 10;
    }

    private final int id;
    private Registry() { created++; id = created; }

    public static int createdCount() { return created; }   // static: no this

    public static void main(String[] args) {
        new Registry();
        new Registry();
        System.out.println(Registry.createdCount()
                + " objects, factor=" + Registry.factor);
        // Output: block 1
        //         init()
        //         block 2, factor=10
        //         2 objects, factor=10
    }
}
```

Read the output as a timeline. The JVM **loads** a class lazily and
**initializes** it on first *active use*: `new`, calling a static method,
reading or writing a non-constant static field, or a reflective
`Class.forName`. Loading a class, subclassing it, or referencing a
`static final` constant does **not** run your static blocks - the classic
"my static block never fires" report. Initialization then runs static
fields and blocks **in textual order, exactly once**, under a lock the
JVM guarantees.

Two consequences that bite across files:

- **Superclass statics run first**, then the subclass's - a `static` block
  in a base class can print before anything in the file you are reading.
- **Order follows trigger order, not file order.** The first code path to
  touch `Other.value` runs `Other`'s static initializers at that moment,
  wherever `Other` lives. Two entry points can therefore produce
  different static-init sequences.

Static methods cannot see instance fields -
`non-static method cannot be referenced from a static context` is javac
telling you there is no `this` here. If the logic needs an object, make it
an instance method or pass the object in. Use `static` for things with no
per-object identity: counters, configuration loaded once, utility
functions, constants, and the private-constructor-plus-factory pattern of
§6.8. Per-object state is an instance field, always.

## 6.5 Overloading and overriding: which method runs

**Overloading** is the same method name with different parameter lists in
one class. Selection happens at **compile time** in three phases: first a
method applicable *without* boxing or varargs, then one with boxing, only
then varargs. The most specific applicable method wins in whichever phase
first finds any match:

```java
public class Overload {
    static String f(long v)       { return "long"; }
    static String f(Integer v)    { return "Integer"; }
    static String f(Object v)     { return "Object"; }
    static String f(int a, int b) { return "two ints"; }
    static String f(int... xs)    { return "varargs:" + xs.length; }

    public static void main(String[] args) {
        int i = 5;
        System.out.println(f(i));        // Output: long
        System.out.println(f(1, 2));     // Output: two ints
        System.out.println(f(9L));       // Output: long
        System.out.println(f(null));     // Output: Integer
        System.out.println(f());         // Output: varargs:0
    }
}
```

Three rules hide in that output:

- **Widening beats boxing.** `f(i)` picks `f(long)`, not `f(Integer)`.
  Phase 1 allows widening (`int` to `long`) and finds `f(long)`
  applicable, so the search stops there - boxing is never considered. An
  exact `f(int)` would win instead: exact beats everything.
- **Most specific wins.** `f(null)` matches `Integer` and `Object`;
  `Integer` is a subtype, so it wins. Two *unrelated* reference overloads
  are a compile error instead: `pick(null)` with `pick(String)` and
  `pick(Integer)` reports `reference to pick is ambiguous`.
- **Varargs is the last resort.** `f()` has only one applicable method,
  and `f(1, 2)` finds the exact two-int method in phase 1 long before
  varargs is tried.

**Overriding** is different: a subclass redefines a method with the *same*
signature, and the JVM dispatches on the actual object's type at runtime.
Full mechanics are next chapter; one rule matters already - an override
may **narrow** a checked exception but never widen it:

```java
import java.io.IOException;

class Source {
    String read() throws IOException { return "data"; }
}

class BrokenSource extends Source {
    @Override
    String read() throws Exception { return "data"; }
    // error: BrokenSource.read() cannot override Source.read();
    //        overriding method does not throw Exception
}

class QuietSource extends Source {
    @Override
    String read() { return "data"; }        // legal: throws nothing
}
```

Callers of `Source` were promised only `IOException`; an override that
throws `Exception` would force every existing caller to handle more than
they signed up for - a silent API break. `QuietSource` keeps the promise
by throwing less. Put `@Override` on every override: a misspelled
signature then becomes a compile error instead of a runtime surprise.

## 6.6 Access modifiers and encapsulation

Four levels, from the class outward:

| Modifier | Same class | Same package | Subclasses (other packages) | Everyone |
| --- | --- | --- | --- | --- |
| `private` | yes | no | no | no |
| default (none) | yes | yes | no | no |
| `protected` | yes | yes | yes | no |
| `public` | yes | yes | yes | yes |

What each one actually **promises**:

- **`private`** - "only this class." Not subclasses, not same-package
  neighbors. The only modifier that makes an invariant yours alone.
- **default** (package-private) - "this package." Same-package means
  same-JAR code is trusted, so it is a softer promise than it looks.
- **`protected`** - "this package **and** subclasses." The belief that
  protected means "subclasses only" is wrong: package members get it for
  free, and outside code reaches it only through inheritance on its own
  type. It is for deliberate extension points - prefer `private` or
  `public` unless a subclass genuinely needs it.
- **`public`** - "everyone." This is API: every `public` member is a
  promise you must keep, and renaming it later breaks callers you have
  never seen. Make things as private as you can; widen only when a
  caller demands it.

**Encapsulation** is the habit of keeping fields `private` and exposing
behavior instead of state. The subtle part is the getter: primitives and
immutable objects are safe to return, mutable internals are not.

```java
import java.util.List;

public class Basket {
    private double price = 9.5;
    private final java.util.List<String> items = new java.util.ArrayList<>();

    public double getPrice() { return price; }     // a double is a copy: safe

    public List<String> getItems() {
        return List.copyOf(items);                 // a snapshot, not the list
    }

    public static void main(String[] args) {
        Basket b = new Basket();
        try {
            b.getItems().add("smuggled");
        } catch (UnsupportedOperationException e) {
            System.out.println("blocked");
        }
        System.out.println(b.getItems().size());   // Output: blocked
                                                    //         0
    }
}
```

`List.copyOf` hands the caller an unmodifiable snapshot: the `add` throws
`UnsupportedOperationException`, and the basket keeps what it had. Same
for arrays - return `arr.clone()`, not `arr` (§5.3). A getter returning
the live internal collection lets any caller rewrite your state from a
distance, with no method call you can log: every invariant you thought
you owned is now co-owned by everyone holding a reference.

## 6.7 `equals`, `hashCode`, and `toString`

`Object` gives every class three defaults: `equals` and `hashCode` compare
**identity**, and `toString` prints `ClassName@1b6d3586`. The
`==`-versus-`equals` distinction from
[chapter 05](05-arrays-and-strings.md) was about strings; for your own
classes the defaults mean two equal-looking objects are never equal:

```java
import java.util.HashMap;
import java.util.Map;

public class MoneyEqualsOnly {
    private final String currency;
    private final long cents;

    MoneyEqualsOnly(String currency, long cents) {
        this.currency = currency;
        this.cents = cents;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof MoneyEqualsOnly m)) return false;
        return cents == m.cents && currency.equals(m.currency);
    }
    // no hashCode!

    public static void main(String[] args) {
        Map<MoneyEqualsOnly, String> prices = new HashMap<>();
        prices.put(new MoneyEqualsOnly("EUR", 100), "book");
        System.out.println(prices.get(new MoneyEqualsOnly("EUR", 100)));
        // Output: null
    }
}
```

The two keys are `equals`, yet the lookup returns `null`. `HashMap`
computes a key's `hashCode`, picks a bucket from it, and only then
compares with `equals`. Identity hashing puts the two objects in
different buckets, so `equals` is never consulted. Overriding `equals`
without `hashCode` is the most common map bug in Java, and it looks
non-deterministic enough to send people debugging the wrong layer.

**The contract: override both, from the same fields, or neither.**

```java
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;

public class Money {
    private final String currency;
    private final long cents;

    Money(String currency, long cents) {
        this.currency = currency;
        this.cents = cents;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Money m)) return false;
        return cents == m.cents && currency.equals(m.currency);
    }

    @Override
    public int hashCode() {
        return Objects.hash(currency, cents);
    }

    @Override
    public String toString() {
        return currency + " " + cents;
    }

    public static void main(String[] args) {
        Map<Money, String> prices = new HashMap<>();
        prices.put(new Money("EUR", 100), "book");
        System.out.println(prices.get(new Money("EUR", 100)));   // Output: book
        System.out.println(new Money("EUR", 100));               // Output: EUR 100
    }
}
```

The pair must obey: reflexive, symmetric, transitive, consistent while
relevant fields do not change, never equal to `null` - and `hashCode` must
agree: equal objects hash equally, unequal objects *may* collide.
Equality built on mutable fields breaks the contract the moment a key
changes inside a map, one more reason value objects should be immutable
(§6.8). `toString` carries no contract, but overriding it turns
`Money@1b6d3586` into `EUR 100` in every log line - worth doing on
anything you print.

## 6.8 The immutable class recipe

An immutable object is created complete and never changes again. Six
steps, each closing a specific hole:

```java
import java.util.List;

public final class Price {                      // 1. final class: no subclasses
    private final String currency;              // 2. final fields,
    private final long cents;                   //    assigned exactly once
    private final List<String> labels;          //    never handed out raw

    private Price(String currency, long cents, List<String> labels) {
        // 4. defensive copy IN: the caller's list can't change us later
        this.currency = currency;
        this.cents = cents;
        this.labels = List.copyOf(labels);
    }

    // 5. static factory instead of a public constructor
    public static Price of(String currency, long cents, List<String> labels) {
        return new Price(currency, cents, labels);
    }

    // 3. no setters, no mutating methods

    public List<String> labels() { return labels; }   // already unmodifiable
    public String currency() { return currency; }
    public long cents() { return cents; }

    // equals/hashCode/toString built from these fields, as in 6.7

    public static void main(String[] args) {
        Price p = Price.of("EUR", 500, List.of("sale"));
        System.out.println(p.labels());         // Output: [sale]
        try {
            p.labels().add("hack");             // 4. defensive copy OUT
        } catch (UnsupportedOperationException e) {
            System.out.println("blocked");
        }
        // Output: blocked
    }
}
```

Why each rule exists:

- **`final` class.** A subclass can add a mutable field and break every
  assumption its parent made. (`String` and `Integer` are final for this
  reason.)
- **`final` fields.** The JVM treats them as write-once after assignment,
  which is what lets another thread read a fully initialized object
  without locks - the reason immutable objects need no synchronization,
  see [chapter 13](13-concurrency.md).
- **No setters.** State is fixed in the constructor, so there is no code
  path that changes it and no race to win.
- **Defensive copies, both directions.** Copy what comes in (the caller
  keeps a list they can edit) and copy what goes out (they cannot edit
  yours). Skipping either side is the mutability leak:

  ```java
  import java.time.LocalDate;
  import java.util.ArrayList;
  import java.util.List;

  public class DateBook {
      private final List<LocalDate> dates =
              new ArrayList<>(List.of(LocalDate.of(2026, 1, 1),
                                      LocalDate.of(2026, 2, 1)));

      public List<LocalDate> getDates() { return dates; }   // the leak

      public static void main(String[] args) {
          DateBook book = new DateBook();
          System.out.println(book.getDates().size());   // Output: 2
          book.getDates().clear();                      // caller empties MY object
          System.out.println(book.getDates().size());   // Output: 0
      }
  }
  ```

  `DateBook` looked immutable - every field is `final` - and still got
  emptied by code three packages away. `final` freezes the reference, not
  the object it points at. Fix: `return List.copyOf(dates);`.
- **Static factories** (`Price.of(...)`) give named constructors - `of`,
  `parse`, `fromUtc` - and room to validate before allocating. A private
  constructor means every instance is built on the one path that
  maintains the invariants.

For plain data the language now writes most of this itself:
`record Price(String currency, long cents)` generates the final fields,
constructor, `equals`, `hashCode`, `toString`, and accessors. Records are
shallow, though - one with an array field still needs defensive copies in
its compact constructor. Full story:
[chapter 14](14-modern-java-features.md).

## Where this shows up in real projects

1. **Value objects** - `Money`, `OrderId`, `Email`: immutable classes with
   `equals`/`hashCode`, used as map keys and set members all day.
2. **DTOs and entities** - every API request body is a class with fields,
   a constructor, and getters; serialization frameworks reflect over
   exactly this structure.
3. **Configuration holders** - loaded once at startup into a `static final`
   object, then read-only from everywhere.
4. **Utility classes** - `Math`, `Arrays`, your own `StringUtils`: all
   `static` methods plus a private constructor so nobody instantiates them.
5. **Counters and metrics** - `static int` totals, connection pools,
   caches: shared on purpose, with the locking consequences that follow
   (chapter 13).
6. **API boundaries** - libraries that take `List<String>` and immediately
   `List.copyOf` it, so a caller cannot mutate the argument and blame the
   library later.
7. **Log output** - a good `toString` is what makes a stack trace or
   `System.out.println(order)` tell you anything useful.
8. **Map keys in domain code** - `Map<CustomerId, Customer>` works only
   because `equals` and `hashCode` were overridden together.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `reassign(param)` never changes the caller's variable | Java passes the reference by value; the parameter is a local copy | Return the new value and assign at the call site |
| A field reads `0` / `false` / `null` where you expected your default | Fields are zero-filled by the JVM; only locals get definite-assignment checking | Initialize at declaration or in the constructor |
| `non-static method cannot be referenced from a static context` | A `static` method has no `this`, so no instance fields exist for it | Make it an instance method, or pass the object in |
| One "per-instance" counter shows the total for all objects | The field was declared `static` - one copy per class, not per object | Drop `static`; keep it only for genuinely shared state |
| `f(someInt)` printed `long` instead of `Integer` | Widening to `long` wins in phase 1, before boxing is ever considered | Add an exact `f(int)` overload, or call `f(Integer.valueOf(n))` |
| `HashMap.get` returns `null` for a key that `equals` says matches | `equals` was overridden without `hashCode`; the keys land in different buckets | Override both from the same fields, or neither |
| The caller mutates my object through a getter | The getter returned the internal array or list - a mutability leak | Return a copy (`List.copyOf`, `arr.clone()`) or an unmodifiable view |
| A subclass field prints `null` inside a base constructor | The base constructor calls an overridable method before subclass field initializers | Never call overridable methods from a constructor; wire up in a static factory |
| `overriding method does not throw ...` | An override may narrow the `throws` clause, never widen it | Drop the exception from the override, or catch it before it escapes |
| `constructor Point in class Point cannot be applied to given types` | Writing any constructor removes the compiler's implicit no-arg one | Declare the no-arg constructor explicitly when frameworks need it |

## Practice

Work these in one file, breaking each on purpose before fixing it.

1. Build the three-constructor `Point` from §6.2, print all three, then
   delete the no-arg constructor and call `new Point()`.
   **Observe:** javac reports `constructor Point in class Point cannot be
   applied to given types` - the implicit default constructor disappears
   as soon as you write any constructor.
2. Initialization-order lab: add a printing field initializer, a printing
   instance `{ }` block, and a `println` as the constructor's first line.
   **Observe:** initializers and instance blocks run top-to-bottom, all
   before the constructor body, each exactly once.
3. Pass-by-value: run §6.3 as written, then change `reassign` to return
   the new `StringBuilder` and assign at the call site.
   **Observe:** as written the caller still prints `hi` - no assignment
   inside the method reaches the caller's variable; only return-and-assign
   changes what the caller sees.
4. Static lab: print `created` from §6.4 with two objects, then remove
   `static` and print both objects' values; add a `static` block to a
   second class and touch one of its static fields.
   **Observe:** the static version reports the combined total from one
   variable, the instance version reports `1` each, and the second class's
   block runs at first use - not at startup, not in file order.
5. Overloading gauntlet: add `f(int)` to §6.5's class and call `f(i)`
   again; call `f(null)` and `f()`; declare `pick(String)` /
   `pick(Integer)` and call `pick(null)`.
   **Observe:** the exact match flips the output from `long` to your
   label, varargs only wins when nothing else applies, and `pick(null)`
   fails with `reference to pick is ambiguous`.
6. equals/hashCode: delete `hashCode` from §6.7's `Money`, store one key
   in a `HashMap`, `get` with a freshly built equal key.
   **Observe:** the lookup returns `null` while `equals` returns `true`.
   Restore `hashCode` and the value comes back.
7. Mutability leak: run §6.8's `DateBook`, call `getDates().clear()`,
   then switch the getter to `List.copyOf(dates)` and repeat.
   **Observe:** the leak empties your object from outside with no
   exception; the fixed version throws `UnsupportedOperationException`
   and the data stays at 2 entries.

## Questions

1. What distinguishes an instance field from a local variable in scope,
   lifetime, and default values? Why does the JVM zero-fill one but not
   the other, and what does javac say when you read an unassigned local?
2. A method parameter does `sb = new StringBuilder("x")`. Why does the
   caller's variable keep its old value, while `sb.append("!")` in the
   same method does change what the caller sees? What exactly is passed?
3. State the full initialization order for a new object: static members,
   field initializers, instance blocks, constructor body, `super()`, and
   `this(...)`. Where does the implicit `super()` go, and why does adding
   a constructor break `new Point()`?
4. When does static initialization run, in what order, and what counts as
   "first active use"? Why can static-init order surprise you when the
   classes live in different files?
5. Given overloads `f(long)`, `f(Integer)`, `f(Object)`, `f(int,int)`, and
   `f(int...)`: which is chosen for an `int`, for two `int`s, and for no
   arguments? Name the rules behind each answer, and give the error for
   `pick(null)` when `pick(String)` and `pick(Integer)` exist.
6. Why must `equals` and `hashCode` be overridden together? Walk through
   what a `HashMap` does with a key when only `equals` is overridden, and
   state the symptom.
7. Name four rules of the immutable-class recipe and explain what goes
   wrong when `getDates()` returns the internal list. Why does `final` on
   the field not save you?

## Answers

1. **Scope, lifetime, defaults.** A field belongs to the object and lives
   with it; a local belongs to one method activation and dies with it.
   Fields are zero-filled (`0`, `0.0`, `false`, `null`) because their
   storage is allocated in bulk and must never expose another program's
   bytes; locals get no fill - javac's definite-assignment analysis
   (§4.9) rejects a read before an assignment with
   `variable x might not have been initialized`.

2. **The reference - the pointer - is copied; the object is not.** The
   parameter is a fresh local initialized with the caller's reference.
   `sb = new ...` rebinds only that local, so the caller's variable still
   names the old object. `sb.append("!")` writes *through* the copied
   reference to the one shared object both variables point at. Fix
   `reassign`-shaped code by returning the new value and assigning it at
   the call site.

3. **Static members first** (once, at class load), then per object: (a)
   fields zero-filled; (b) `super()` - explicit or the implicit one
   javac inserts - runs the superclass; (c) field initializers and
   instance blocks run in textual order; (d) the constructor body runs.
   A `this(...)`-delegating constructor skips to another constructor, and
   initializers run once, at the end of that chain. Writing any
   constructor removes the implicit no-arg one, so `new Point()` fails
   until you declare it.

4. **On first active use:** `new`, a static method call, a read or write
   of a non-constant static field, or reflective `Class.forName`. Loading
   the class, subclassing it, or touching a `static final` constant does
   not trigger it. Static fields and blocks then run **in textual order,
   exactly once**, superclass before subclass. Across files the order
   follows whichever code path touches a class first, so two entry points
   can print different static-block sequences.

5. **`f(i)` picks `f(long)`** - phase 1 (no boxing) finds it applicable
   by widening, so boxing is never reached; **`f(1, 2)` picks
   `f(int,int)`** - exact match in phase 1 beats varargs, phase 3 only;
   **`f()` picks `f(int...)`** - the only applicable method. Rules:
   phases run strict-then-boxing-then-varargs, most specific wins within
   a phase, widening is preferred to boxing. `pick(null)` with unrelated
   `pick(String)` and `pick(Integer)` is a compile error:
   `reference to pick is ambiguous`.

6. **`hashCode` decides the bucket, `equals` decides the match.**
   `HashMap` computes the key's hash, indexes a bucket array, then
   compares with `equals` only inside that bucket. With identity hashing,
   two equal objects get different hashes, land in different buckets, and
   `get` returns `null` while `equals` returns `true` - the value is in
   the map, just not where you looked. Override both from the same fields,
   or neither. The symptom: a `get` returning `null` for keys you just
   `put`.

7. **The recipe:** `final` class (subclasses can add mutable state),
   `final` fields assigned once, no setters, defensive copies in *and*
   out, static factories over public constructors - plus `equals` /
   `hashCode` / `toString` from the value fields. `getDates()` returning
   the internal list is a mutability leak: `final` freezes the
   *reference*, not the list it points at, so any caller can `clear()` your
   object from outside with no exception. The fix is
   `return List.copyOf(dates);` (or `arr.clone()`), so the caller edits a
   snapshot and your state stays where you put it.

## What you know now

- Fields versus locals: scope, lifetime, and the zero-fill rule -
  `0` / `0.0` / `false` / `null` for fields, proven-assigned only for
  locals.
- Constructors: the implicit no-arg one that vanishes when you write any
  constructor, overloading, `this(...)` delegation, implied `super()`, and
  the order - fields top-to-bottom, then the constructor body.
- Why `this` escaping a constructor reads uninitialized fields, and why
  constructors never call overridable methods or publish themselves.
- Java is pass-by-value: the reference is copied, so `reassign(param)`
  cannot reach the caller while `mutate(param)` can.
- `static`: one copy per class, no `this`, static members run in textual
  order on first active use - and the class-loading rules that decide
  when that is.
- Overloading resolution (widening beats boxing, most specific wins,
  varargs last) versus overriding (runtime dispatch, `throws` may narrow
  but never widen).
- The four access modifiers and what each promises, plus encapsulation
  with getters that return snapshots instead of internals.
- `equals`/`hashCode` as a pair - why one alone breaks `HashMap` lookups -
  and `toString` as free log readability.
- The immutable-class recipe, and why one leaking getter undoes it all.

Next: Inheritance and polymorphism - `extends`, overriding in full, and the
`Object` methods you are supposed to override together.
