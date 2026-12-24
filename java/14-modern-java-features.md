---
layout: default
title: Modern Java features
parent: Java
nav_order: 14
---

# Modern Java features

Java 8 changed everything: lambdas, streams, `Optional`, and a style of code
that finally stopped fighting the language. After that the releases kept
coming - 9 through 25 trimmed the same categories of pain: `var` killed
obvious type noise, text blocks killed escaped quotes, switch expressions
killed fall-through, records killed the thirty-line getter class, pattern
matching killed the `instanceof`-then-cast dance, and sealed classes gave you
a way to say "these types and no others." The Java that is being written in
2026 looks nothing like 2011's, and none of it requires rewriting anything.

This chapter is the catalog, feature by feature, with the gotchas each one
carries - because half of these have a limit people discover in code review
(`var` hiding a type, `List.of` refusing to grow, records in an ORM). Each
section gives you the syntax, the rule, and the moment where the feature stops
helping.

It ends with the honest part: which features a team can adopt today without
argument, which need a discussion, and how to check - or set - the language
level your compiler is actually using. Chapters 6, 8, and 10 already pointed
here for records, sealed types, `var`, and text blocks; this is where they
land.

## 14.1 The story - and `var`

A quick map of the terrain: Java 8 (2014) was the big one. 9 gave modules and
the `Path` API's smaller cousins; 11 gave `var` (finalized) and the `Files`
readers/writers; 14 finalized switch expressions; 16 finalized records and
`instanceof` pattern matching; 17 is the long-term-support baseline most teams
are on; 21 is the other one - virtual threads, sealed and pattern matching
final, sequenced collections. Features ship as preview first, then finalize,
which is why you'll see version labels throughout this chapter.

`var` is the smallest of the modern features and the most argued about:

```java
var names = new ArrayList<String>();        // type is obvious from the right side
var stream = Files.lines(Path.of("a.txt")); // obvious: a Stream<String>
var count = 0;                              // obvious: int

for (var line : lines) { }                 // works in enhanced for too
System.out.println(names.getClass());
// Output: class java.util.ArrayList
```

The rule: **`var` is a local-variable feature only.** It works on local
variables with an initializer (and enhanced-for variables); it does not work on
fields, method parameters, or as a way to dodge writing a type where the type
isn't inferable. The compiler reads the right-hand side and the declaration
becomes exactly what it would have been without `var` - no dynamic typing, no
weakness, pure noise removal.

When it helps: the right side says the type out loud - `new`,
constructor calls, `getInstance()`-style factories, stream chains. The line
gets shorter and the *intent* (what you're doing) stands out instead of the
boilerplate (what the type is).

When it hurts, and this is the honest half:

```java
var result = service.process(order);   // what IS result? Order? Optional<Order>? void?
var x = config.getValue();             // now the name is doing all the work - or not
```

If the right side doesn't name the type, `var` removed information a reader
needed, and the declaration got *worse*. The test to apply: read the line out
loud. If you'd say the type anyway, let the compiler say it; if you'd have to
look it up, write the type. Long chains also hide awkwardness - `var` on a
six-link stream pipeline makes the intermediate types invisible, which is
either fine (they're obvious) or a debugging problem (they're not).

## 14.2 Text blocks

Before text blocks, every multi-line string in Java was a wall of `\"` and
`+` concatenation:

```java
// the old way - every quote escaped, every line a concatenation
String json = "{\n" +
              "  \"name\": \"Ada\",\n" +
              "  \"lang\": \"Java\"\n" +
              "}";

// Java 15+: a text block - triple quotes, real newlines, no escapes
String json2 = """
        {
            "name": "Ada",
            "lang": "Java"
        }
        """;
System.out.println(json2);
// Output:
// {
//     "name": "Ada",
//     "lang": "Java"
// }
```

The rules that matter:

- **The closing `"""` decides the indentation.** Incidental whitespace - the
  common indentation shared by all lines - is stripped based on where the
  closing delimiter sits. Move it left or right and the whole block's
  indentation moves with it, which is why the closing quotes usually align
  with the content's left edge.
- **The first newline after the opening quotes is dropped.** `"""` followed by
  `text` starts with `text`, not a blank line.
- **You still escape what needs escaping:** `\"` for a quote inside, `\\` for a
  backslash. The `\s` escape is special - it's a space that *survives*
  whitespace stripping, the way to keep trailing spaces on a line.
- **It's still a `String`.** Every method you know applies, plus `formatted`:

```java
String table = """
        +--------+--------+
        | name   | score  |
        | %-6s | %6d    |
        +--------+--------+
        """.formatted("ada", 42);
System.out.println(table);
// Output:
// +--------+--------+
// | name   | score  |
// | ada    |     42 |
// +--------+--------+
```

The failure mode to know: text blocks are for *display* text - SQL, JSON, HTML,
ASCII art, log formats. They are a poor choice for code that gets assembled
programmatically (a query with ten parameters belongs in a statement API), and
they normalize line endings to `\n` regardless of platform, which is usually
what you want.

## 14.3 Switch expressions: arrows and `yield`

The classic `switch` was a control-flow statement with a decade of scars:
fall-through (forget `break`, execute the next case), no useful return value,
and a default you had to remember. The switch *expression* (Java 14) replaces
the colon labels with arrows and makes the whole thing a value:

```java
int size = switch (level) {
    case "xs"  -> 1;
    case "sm"  -> 2;
    case "md"  -> 3;
    default    -> 4;               // arrow cases NEVER fall through
};
// Output: level="md" → size=3, and nothing below it runs
```

- **No fall-through.** Each arrow case ends at its own body. Stack cases you
  want to share on one line: `case "sm", "md" -> 2;`
- **It must be exhaustive.** The compiler checks that every possible input has
  a branch - for enums and for sealed hierarchies (§14.6) that means no
  `default` is needed, because it can *prove* coverage. That's a bug class
  eliminated at compile time: adding a new enum constant makes every incomplete
  switch a build error instead of a runtime surprise.
- **Statements vs expressions.** As a statement (assigned to nothing) you don't
  need a `default`; as an expression you do - unless the compiler can prove
  exhaustiveness itself.

When the case body needs several statements, `yield` produces the value - and
note the syntax difference from the old `break`:

```java
String grade = switch (score / 10) {
    case 10, 9 -> "A";
    case 8, 7  -> "B";
    default    -> {
        if (score > 60) yield "C";     // yield = "the value of this arm"
        else yield "F";
    }
};
System.out.println(grade);
// Output: A   (score = 95)
```

`yield` is a contextual keyword - a variable named `yield` still compiles
until Java... it never did conflict in practice, but know that `break` inside
a switch *expression* arm is now a compile error where the old code needed it.
For an exhaustive switch over your own sealed types, §14.6 shows why this
feature exists.

## 14.4 Pattern matching: `instanceof`, and switch with patterns

For twenty years every type test in Java looked like this:

```java
// the old dance: test, then cast, then hope the types still match
if (obj instanceof String) {
    String s = (String) obj;            // a cast that repeats the test
    System.out.println(s.length());
}
```

Pattern matching for `instanceof` (Java 16) collapses the test and the cast
into one declaration:

```java
if (obj instanceof String s) {          // s is in scope ONLY inside the block,
    System.out.println(s.length());     // and only if the test passed
}
```

The compiler does the work: `s` is assigned only when the `instanceof` is
true, its type is `String`, and it's not visible after the block - so the old
"cast then re-check" defensiveness disappears. The value of the feature isn't
the characters saved, it's that **test and cast can no longer drift apart** -
you cannot end up casting something you didn't test for.

The same idea, grown up, is pattern matching in `switch` (Java 21, after three
preview rounds). A case can bind the value:

```java
static String describe(Object o) {
    return switch (o) {
        case null            -> "nothing";                 // null handled explicitly, finally
        case Integer i when i > 0 -> "positive int " + i;  // guard: pattern + condition
        case Integer i      -> "int " + i;
        case String s when s.isBlank() -> "blank string";
        case String s       -> "text: " + s;
        case int[] arr      -> "array of " + arr.length;
        default             -> "something else";
    };
}

public class Patterns {
    public static void main(String[] args) {
        System.out.println(describe(42));
        System.out.println(describe(-1));
        System.out.println(describe("   "));
        System.out.println(describe(new int[]{1, 2, 3}));
    }
}
// Output: positive int 42
//         int -1
//         blank string
//         array of 3
```

Rules to internalize:

- **Order matters.** Cases are checked top to bottom; `Integer i when i > 0`
  must come before plain `Integer i`, or the guarded one is dead code (the
  compiler warns).
- **Guards use `when`.** `case String s when s.length() > 5 -> ...` - the
  pattern binds, the guard filters. A guarded case never contributes to
  exhaustiveness, because the compiler can't prove the guard.
- **Record patterns destructure.** With a record you can bind its parts
  directly - `case Point(int x, int y)` - which is where this feature starts
  paying real rent:

```java
record Point(int x, int y) {}

static String quadrant(Point p) {
    return switch (p) {
        case Point(0, 0)      -> "origin";
        case Point(var x, 0)  -> "on x-axis at " + x;
        case Point(var x, var y) when x > 0 && y > 0 -> "quadrant 1";
        case Point(var x, var y) -> "somewhere at " + x + "," + y;
    };
}

public class RecordPatterns {
    public static void main(String[] args) {
        System.out.println(quadrant(new Point(0, 0)));
        System.out.println(quadrant(new Point(3, 0)));
        System.out.println(quadrant(new Point(2, 5)));
    }
}
// Output: origin
//         on x-axis at 3
//         quadrant 1
```

(Record patterns and the switch form above are Java 21+; `instanceof` patterns
are Java 16+.) Exhaustiveness on sealed types ties it together in §14.6.

## 14.5 Records

A record is a class whose entire purpose is to carry data. One line replaces
the constructor, the accessors, `equals`, `hashCode`, and `toString`:

```java
public record Point(int x, int y) {
    public static Point origin() { return new Point(0, 0); }   // extra members allowed
}

class Demo {
    public static void main(String[] args) {
        Point p = new Point(3, 4);
        System.out.println(p);            // generated toString: Point[x=3, y=4]
        System.out.println(p.x());         // accessor is x(), NOT getX()
        System.out.println(p.equals(new Point(3, 4)));   // generated: value equality
        System.out.println(p.y());
    }
}
// Output: Point[x=3, y=4]
//         3
//         true
//         4
```

What the compiler generates: a constructor with all components, final private
fields, accessors named after components (`x()`, not `getX()`), and
value-based `equals`/`hashCode`/`toString` over the components. That's the
whole contract - and it's why records are the right shape for DTOs, value
objects, coordinates, options, results: things defined by *what they contain*.

**Compact constructors** are where you enforce invariants without writing the
whole parameter list:

```java
public record Money(String currency, long cents) {
    public Money {                                   // no parameter list - it IS the canonical one
        if (!currency.equals("USD") && !currency.equals("EUR")) {
            throw new IllegalArgumentException("unknown currency: " + currency);
        }
        if (cents < 0) throw new IllegalArgumentException("negative money");
    }
}

class MoneyDemo {
    public static void main(String[] args) {
        Money m = new Money("USD", 150);
        System.out.println(m.currency() + " " + m.cents());
        try { new Money("JPY", 5); } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
// Output: USD 150
//         rejected: unknown currency: JPY
```

The body runs after the parameters are assigned and before the fields are set,
with no parameter list - normalize here (trim, default, validate), and assign
fields directly by name if you reassign.

**When NOT to use a record** - the half people skip:

- **Mutable domain entities.** JPA/Hibernate entities, anything with setters
  and an identity that changes over time: records are final, immutable, and
  framework- and mapping-unfriendly by design. A record is a value; an entity
  is a *thing with a history*. Chapter 6's class-building rules still apply to
  those.
- **When identity matters.** Records use value equality: two records with the
  same fields are equal. If you need "same object, not same data" (think of an
  ORM's identity map), a record will quietly break the assumption.
- **When you need defensive copies or validation of array contents.** A record
  stores the component as given - `record Wrap(int[] data)` does *not* copy the
  array, so the caller can mutate it after construction. Copy it yourself in a
  compact constructor if that matters.

**Records and JSON:** Jackson supports records since 2.12 and Gson since 2.10 -
both bind JSON to the canonical constructor. So records as API DTOs are a
normal, well-trodden choice; just keep the component names aligned with the
JSON field names (or annotate), and remember records serialize with their
component names as keys.

## 14.6 Sealed classes: the modeling tool

Sometimes a type has exactly one set of subtypes, and you want the compiler to
know it: shapes, payments, events, AST nodes. `sealed` (Java 17) says "these
subclasses, and no one may add more":

```java
public sealed interface Shape permits Circle, Square, Triangle {}

public record Circle(double r) implements Shape {}
public record Square(double side) implements Shape {}
public record Triangle(double base, double height) implements Shape {}

class Shapes {
    static double area(Shape s) {
        return switch (s) {                                   // exhaustive - no default needed
            case Circle c    -> Math.PI * c.r() * c.r();
            case Square q    -> q.side() * q.side();
            case Triangle t  -> 0.5 * t.base() * t.height();
        };
    }

    public static void main(String[] args) {
        System.out.printf("%.2f%n", area(new Circle(1)));
        System.out.printf("%.2f%n", area(new Square(2)));
    }
}
// Output: 3.14
//         4.00
```

The rules:

- A sealed type **permits** its subtypes explicitly (`permits A, B, C`), or
  implicitly if they're declared in the same file. Permitted subtypes must be
  `final`, `sealed`, or `non-sealed` - a sealed hierarchy cannot be open-ended
  by accident.
- Subtypes must be in the same package (or module) as the sealed parent - so
  the set really is closed to outside code.
- **The payoff is the exhaustive switch.** Because the compiler knows every
  subtype, `area()` needs no `default` - and when you add a fourth `Shape`,
  the build fails at every switch that must handle it. That's the modeling
  tool in one sentence: *a closed set of cases the compiler can check for you.*

Where it fits: domain modeling with a fixed variant set (sum types - the
closest Java gets to an algebraic data type), command/event hierarchies, ASTs
and DSLs. Where it doesn't: when subtypes legitimately arrive from plugins or
other libraries (that's an open hierarchy - interfaces without `sealed`), or
when you'd `permits` one class just to satisfy the compiler.

Combined with §14.4, the pattern to remember is: **records for the leaves,
sealed for the union, `switch` for the logic.** Three small features doing the
job of a language-level sum type.

## 14.7 The small wins: strings, collections, `Optional`

Not every modern feature needs a section. These are the ones you'll use the
same day you learn them.

**Immutable factories** (Java 9) - and their two caveats:

```java
import java.util.List;
import java.util.Map;
import java.util.Set;

List<String> a = List.of("x", "y");      // fixed size, no nulls
Set<Integer> b = Set.of(1, 2, 3);
Map<String, Integer> c = Map.of("a", 1, "b", 2);

try { a.add("z"); } catch (UnsupportedOperationException e) {
    System.out.println("no growing: " + e.getMessage());
}
try { List.of("ok", null); } catch (NullPointerException e) {
    System.out.println("no nulls: " + e.getMessage());
}
System.out.println(a);
// Output: no growing: null
//         no nulls: null
//         [x, y]
```

Caveat one: **fixed size** - any mutation throws
`UnsupportedOperationException`. Caveat two: **nulls are rejected at
construction** - which is a gift (nulls never enter your data) and a surprise
(the first `null` from somewhere upstream now throws where it didn't before).
Also know: `Map.of` iteration order is unspecified, so `getFirst` on it is
nonsense (§ below); and to copy into a growable collection, wrap it:
`new ArrayList<>(List.of(...))`. `List.copyOf(existing)` is the copy-based
variant - same null rejection.

**`Stream.toList()`** (Java 16) - the collector you no longer need:

```java
import java.util.List;
import java.util.stream.Stream;

class Streams {
    public static void main(String[] args) {
        List<String> upper = Stream.of("a", "b", "c")
                .map(String::toUpperCase)
                .toList();                 // no Collectors import, no parentheses soup
        System.out.println(upper);
        try { upper.add("d"); } catch (UnsupportedOperationException e) {
            System.out.println("unmodifiable");
        }
    }
}
// Output: [A, B, C]
//         unmodifiable
```

`toList()` returns an unmodifiable list (and allows `null` elements, unlike
`List.of`); `collect(Collectors.toList())` still exists and still returns a
modifiable one. Default to `toList()` - handing out modifiable copies you
didn't intend to share is how aliasing bugs start.

**Sequenced collections** (Java 21) - one interface for "has an order and ends":

```java
// Java 21+
import java.util.List;

class Sequenced {
    public static void main(String[] args) {
        var nums = List.of(10, 20, 30);
        System.out.println(nums.getFirst());          // 10
        System.out.println(nums.getLast());           // 30
        System.out.println(nums.reversed());          // [30, 20, 10]
    }
}
// Output: 10
//         30
//         [30, 20, 10]
```

`SequencedCollection` sits under `List`, `Deque`, `LinkedHashSet` and friends:
`getFirst`/`getLast` (throwing on empty), `addFirst`/`addLast` on the mutable
ones, `reversed()`. On the map side, `SequencedMap` gives `getFirstKey`,
`firstEntry`, `lastEntry` - but only for maps with a defined order
(`LinkedHashMap`, `TreeMap`); `HashMap` and `Map.of` have none, so "first" is
undefined there. Before Java 21 you wrote `list.get(0)` and
`list.get(list.size() - 1)` - now the operation is named and works across the
family.

**`String` methods** (Java 11 unless noted):

```java
String s = "  spaced out  ";
System.out.println("'" + s.strip() + "'");        // 'spaced out' - removes all unicode whitespace
System.out.println("'" + s.trim() + "'");          // same here, but trim only knows <= U+0020
System.out.println(s.isBlank());                   // false - has non-whitespace
System.out.println("   ".isBlank());               // true - strip() is "" too
System.out.println("ab".repeat(3));                // ababab
"one\ntwo\nthree".lines().forEach(l -> System.out.println(">" + l));
// Output: 'spaced out'
//         'spaced out'
//         false
//         true
//         ababab
//         >one
//         >two
//         >three
```

`strip` beats `trim` (it understands Unicode whitespace like non-breaking
space), `isBlank` is `strip().isEmpty()` in one call, `repeat` deletes the
`StringBuilder` loop, `lines` splits on line terminators and returns a `Stream`
- and `formatted` was already used in the text-block section.

**`Optional` recap** - the rule from [chapter 11](11-lambdas-and-streams.md)
still stands: `Optional` is a **return type, never a field**. Use it when a
method may not have a value (`Optional<User> find(String id)`), chain with
`map`/`flatMap`/`orElse`, and convert to a real value at the edge with
`orElseThrow()` (§9.8 of the exceptions chapter covers what `get()` without a
check costs you).

## 14.8 Which features to use today - and `--release`

The feature catalog is only useful if you know what's safe to type in a shared
codebase. The honest ranking:

- **Safe to use everywhere (Java 17 baseline):** `var` where the right side
  names the type, text blocks, switch expressions with arrows,
  `instanceof` patterns, records for DTOs and values, `List.of`/`Map.of` with
  their caveats, `Stream.toList()`, `String.strip/repeat/isBlank`, `Files.*`
  from chapter 12. None of these change behavior; all read better.
- **Discuss on your team:** `sealed` classes - they're a *modeling commitment*
  (the subtype set is now closed to the whole codebase), so they deserve a
  conversation about the domain before they appear. Also worth agreeing on:
  when `var` is banned in code review (some teams limit it to declarations
  with `new` on the right).
- **Know, and check your level first:** switch patterns with `when` guards and
  record patterns (Java 21), sequenced collections (`getFirst`, Java 21),
  virtual threads (chapter 13, Java 21). They compile only on 21+, and
  preview-era syntax may differ from what you read online - the version label
  on every snippet in this chapter is the contract.

**Checking and setting the language level.** Your code's features are capped
two ways: the JDK you compile with, and the target you're compiling for.
`javac --release N` sets source level, bytecode target, *and* the API surface
in one flag - it's the one to use, because it also stops you from accidentally
calling an API that doesn't exist on your production JDK:

```bash
javac --release 17 Main.java          # Java 17 features OK, 21 features rejected
javac Main.java                       # defaults to whatever your JDK is
java Main                             # run it
java -version                         # "17.0.x" or "21.0.x" - what's installed
# Output (javac --release 17 on a switch-with-when snippet):
#   error: pattern matching for switch is a preview feature and is disabled by default
#   (or: this construct is only accepted at source level 21 or above)
```

In Maven, `maven.compiler.release`; in Gradle, `java { toolchain { languageVersion = JavaLanguageVersion.of(17) } }`. The two places
language level bites teams: a developer on JDK 21 writes a `when` guard, CI on
17 rejects it - `--release` makes the disagreement a build failure instead of
a production incident. When you *do* move the baseline, move it in one commit,
everywhere, and run the test suite: the upgrade story is in
[chapter 17](17-building-and-testing.md).

## Where this shows up in real projects

1. **DTOs and API payloads.** `record` for request/response bodies - the
   thirty-line class collapses to one line, and Jackson binds it directly
   (§14.5).
2. **SQL and JSON in code.** Text blocks for multi-line statements and
   payloads, `formatted` for the parameters (§14.2).
3. **Parsing and dispatch.** `instanceof` patterns in parsers, exhaustive
   `switch` over a sealed event hierarchy in message handlers (§14.4, §14.6).
4. **Config and flags.** `var` for local plumbing, `List.of` for fixed
   argument lists, `String.strip`/`isBlank` on values read from environment
   variables (§14.1, §14.7).
5. **Domain modeling.** Sealed interface + record leaves + exhaustive switch -
   the sum-type pattern for payments, commands, or states (§14.6).
6. **Build pipelines.** `--release 17` in CI so a developer's JDK 21 can't
   sneak version-specific syntax past the build (§14.8).
7. **Code review.** The `var` discussion ("what's the type here?"), the
   `List.of` mutation surprise, and the record-in-an-entity objection are the
   three modern-feature reviews that recur (§14.1, §14.7, §14.5).
8. **Collection cleanup.** `getFirst`/`getLast` replacing `get(0)`/
   `get(size()-1)` in code that's touched anyway (Java 21+, §14.7).

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `var` makes a line unreadable - nobody knows the type | The right side doesn't name it (`service.process(x)`) | Write the type; keep `var` for `new X(...)`, factories, obvious chains |
| `List.of(...).add(...)` throws `UnsupportedOperationException` | Immutable factories are fixed-size by design | Wrap when you need to grow: `new ArrayList<>(List.of(...))` |
| `NullPointerException` from `List.of` where the old code tolerated null | The factories reject nulls at construction | Filter/map nulls first, or use `Collections.unmodifiableList(new ArrayList<>(...))` |
| Switch expression: "this label is dominated by a previous case" | An unguarded case precedes a guarded one (`case Integer i` before `case Integer i when ...`) | Order cases specific-to-general: guards first |
| Exhaustive switch errors after adding an enum constant or sealed subtype | That's the feature working: the compiler re-checks every switch | Add the new case - or add a `default` if the open-ended fallback was intentional |
| `case Point(0, 0)` doesn't compile as expected on an older toolchain | Record patterns / switch patterns need Java 21 (they were preview in 19-20) | Label the snippet, raise `--release`, or fall back to `instanceof` (Java 16) |
| A record used as an ORM entity fails to persist (no setters, no no-arg constructor) | Records are immutable values; entity frameworks want mutable identity | Keep records for DTOs/values; use plain classes for entities (chapter 6) |
| Text block indentation is off after reindenting the code | Incidental whitespace is measured from the closing `"""` | Move the closing delimiter with the block's left edge |
| Code with `when` guards compiles on your laptop, fails in CI | Your JDK is 21, CI's is 17 | `javac --release <baseline>` locally and in the build to match |
| `Map.of(...).getFirst()` gives a surprising key (or doesn't compile) | `Map.of` has no iteration order; "first" is undefined | Use `LinkedHashMap` when insertion order matters (§14.7) |

## Practice

1. Rewrite one real class of yours as a record - a DTO with three fields.
   **Observe:** the getters become `field()`, `equals`/`hashCode`/`toString`
   appear for free, and a `new` with wrong argument count fails to compile.
   Then try to add a setter. **Observe:** you can't - decide from there whether
   it was a value or an entity (§14.5).
2. Take a JSON string you're building with `+` concatenation and convert it to
   a text block with `.formatted()` for the dynamic parts. **Observe:** no `\"`
   anywhere, and moving the closing `"""` visibly shifts the whole block's
   indentation (§14.2).
3. Write the classic `instanceof` + cast dance, then the pattern-matching
   version. **Observe:** identical behavior, and the pattern version makes it
   structurally impossible to cast without testing (§14.4).
4. Build the sealed `Shape` hierarchy and its exhaustive switch. Add a
   fourth subtype `Ellipse`. **Observe:** the compiler points at `area()` with
   an exhaustiveness error - the closed set doing its job (§14.6).
5. Run the `describe(Object)` switch with `null` passed in, on Java 21.
   **Observe:** "nothing" - `case null` is an ordinary arm now, and the
   `NullPointerException` you used to get from `switch` on null is gone. Then
   remove one `case Integer` arm. **Observe:** a compile error about
   non-exhaustive switching (§14.4).
6. Reproduce the `List.of` surprises: call `add`, then pass a `null` element.
   **Observe:** `UnsupportedOperationException` and `NullPointerException` -
   two exceptions that document the caveats better than prose. Copy into an
   `ArrayList` and repeat. **Observe:** both work (§14.7).
7. Compile a Java 21 snippet (a `when` guard or `getFirst()`) twice: once with
   `javac Main.java`, once with `javac --release 17 Main.java`. **Observe:**
   the second rejects it with a source-level error - that flag is your team's
   version contract (§14.8).

## Questions

1. What does `var` actually do, and name two places it is *not* allowed.
   Give one line where it helps and one where it hurts.
2. How does a text block decide how much indentation to strip? What happens to
   the first newline after the opening `"""`?
3. What does arrow syntax change about `switch`? Why can an exhaustive switch
   over a sealed type omit `default`?
4. What's the difference between `break` and `yield` in a switch, and which
   one does a switch *expression* with a block arm use?
5. What does `instanceof String s` buy you over `instanceof String` plus a
   cast? Where is `s` in scope?
6. List three things a record gets for free, and two situations where you
   should *not* model something as a record.
7. What does `sealed` + `permits` guarantee, and what breaks in the codebase
   when a new subtype is added to a sealed hierarchy?
8. Two caveats of `List.of`, and how do `getFirst`/`getLast` relate to
   `Map.of`? What does `--release` control?

## Answers

1. **`var` is local type inference:** the compiler reads the initializer and
   writes the same declaration you would have. It's not allowed on **fields**,
   **method parameters**, or anywhere the type isn't inferable from an
   initializer. It helps when the right side says the type; it hurts when it
   doesn't:

   ```java
   var order = new Order();                       // Output: helps - obvious type, less noise
   var result = service.process(order);           // Output: hurts - what IS result?
   ```

2. **The closing `"""` line's indentation is the baseline:** common leading
   whitespace up to that column is stripped from every line. The newline
   immediately after the opening `"""` is dropped, so content starts on the
   next line without a leading blank. Move the closing quotes and the whole
   block's indentation moves with them.

3. **Arrow cases don't fall through** - each arm is self-contained, and as an
   expression the switch must produce a value from every arm. Over a sealed
   type (or a complete enum) the compiler can *prove* all cases are covered,
   so `default` is unnecessary - and adding a subtype becomes a compile error
   at every switch that must handle it.

4. **`break` exits the old statement switch and (in expression form) can't
   produce a value; `yield` produces the arm's value** from a block body.
   Arrow arms need neither; multi-statement arms use `yield`:

   ```java
   int n = switch (x) {
       case 1 -> 10;
       default -> { int t = x * 2; yield t; }
   };
   // x = 5 → Output: 10 (default arm: t = 10, yielded)
   // x = 7 → Output: 14
   ```

5. **Test and bind in one step.** `s` exists only when the test passed, has the
   narrowed type, and is scoped to the block - so there's no cast to repeat,
   and no way to drift from test to use. The old form kept the two in sync only
   by discipline (§14.4).

6. **Free:** constructor, final fields, `x()`-style accessors, value
   `equals`/`hashCode`/`toString`. **Don't use records for:** mutable
   framework entities (ORM needs setters/no-arg constructor) and anything
   needing identity-based equality or defensive copies of arrays (the
   constructor stores components as-is).

7. **`sealed` + `permits` closes the hierarchy:** only the listed subtypes
   exist, each of which must be `final`/`sealed`/`non-sealed`, in the same
   package/module. When a new subtype is added, every exhaustive `switch` over
   the hierarchy fails to compile until it's handled - the closed set turns a
   runtime "unhandled case" into a build error.

8. **`List.of` is fixed-size (mutation throws `UnsupportedOperationException`)
   and rejects nulls (`NullPointerException` at construction).**
   `getFirst`/`getLast` come from `SequencedCollection` (Java 21) and need a
   defined order - `List` has one, `Map.of` doesn't, so "first key" is only
   meaningful on ordered maps like `LinkedHashMap`. **`--release N`** pins
   source level, bytecode target, and the API surface to N, so you can't
   accidentally use a newer API or newer syntax than the baseline allows.

## What you know now

- The post-Java-8 map: which version finalized which feature, and why
  preview-then-final means snippets carry version labels.
- `var`: local-only, and the read-it-out-loud test for when it helps.
- Text blocks: indentation stripping by the closing delimiter, `\s`, and
  `formatted()`.
- Switch expressions: arrow labels, no fall-through, exhaustiveness, and
  `yield` for block arms.
- Pattern matching: `instanceof` binding (16), switch patterns with `when`
  guards and record patterns (21), and why case order matters.
- Records: generated members, compact constructors for invariants, and the
  three situations not to use them - plus JSON support in Jackson/Gson.
- Sealed hierarchies: `permits`, the final/sealed/non-sealed rule, and the
  exhaustive switch that makes the compiler police your domain model.
- The small wins: `List.of`/`Map.of` null-rejection and fixed size,
  `Stream.toList()`, sequenced `getFirst`/`getLast`, `strip`/`repeat`/
  `isBlank`, and `Optional` as a return type only.
- The adoption ranking (safe / discuss / know) and `--release` as your team's
  language-level contract.

Next: [Annotations and reflection](15-annotations-and-reflection.md) - where
the annotations you've been writing all along actually get read.
