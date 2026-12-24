---
layout: default
title: Lambdas and streams
parent: Java
nav_order: 11
---

# Lambdas and streams

Java spent its first decade writing `new Runnable() { public void run() { ... } }`
for everything. Java 8 arrived with two related ideas: **lambdas** - small
anonymous functions you can pass around - and **streams** - a pipeline model
for transforming collections that reads top to bottom like a description of the
result. Between them, the code that used to be nested loops with an
accumulator now looks like a sentence.

This chapter builds them in order. First the lambda itself: how an anonymous
class collapses into one expression, the five functional interfaces you'll
actually use, and the capture rule that trips everyone once. Then method
references, then `Optional` used the way it was designed (and not as a field
type, which is the classic misuse). After that the stream model: source,
intermediate operations, terminal operation, and the laziness rule that
explains why nothing happens until you ask for a result.

We close with collectors - `toList`, `groupingBy`, `joining` - the canonical
"group a list of objects by a key" example, parallel streams (when they help
and when they cost more than they save), and the honest rule for when a plain
loop is still the better tool.

## 11.1 From anonymous class to lambda

Here's the pre-Java-8 way to pass behavior to a method - an anonymous inner
class implementing an interface with one abstract method:

```java
List<String> names = List.of("ada", "ken", "grace");

names.forEach(new Consumer<String>() {
    @Override
    public void accept(String n) {
        System.out.println(n);
    }
});
// Output:
// ada
// ken
// grace
```

Look at what's boilerplate: the interface name, `@Override`, the method
signature, the braces. The only real content is `System.out.println(n)`. A
lambda throws all of that away and keeps the content:

```java
names.forEach(n -> System.out.println(n));   // same behavior, one line
// Output:
// ada
// ken
// grace
```

The compiler infers the rest from context: `forEach` wants a `Consumer<String>`,
so `n` is a `String`, and the body is the `accept` implementation. Three
pieces of syntax, that's all:

```java
n -> System.out.println(n)           // one parameter, expression body
(n) -> System.out.println(n)         // parentheses allowed (required if >1 param)
n -> { System.out.println(n); }      // block body: add braces and a semicolon
(a, b) -> a.compareTo(b)             // two parameters
() -> loadConfig()                   // no parameters
```

The expression body implicitly returns its value; a block body needs an
explicit `return`. And if the body is a single expression, it must be an
*expression* - statements like `if` need the block form (you can still use `if`
*as* an expression in Java 7+... only in the block form, which is why lambdas
with logic usually grow braces).

Lambdas are not objects until the JVM needs them to be - they compile to
invokedynamic call sites, not anonymous classes. That's an implementation
detail you don't have to care about, except for one thing: a lambda *is*
usable wherever a functional interface (§11.2) is expected, and nowhere else.

## 11.2 The five functional interfaces

A **functional interface** has exactly one abstract method (plus any number of
`default` and `static` methods). That single method is what a lambda implements,
so the interface's shape *is* the lambda's signature:

| Interface | Signature | One-liner use |
| --- | --- | --- |
| `Function<T, R>` | `R apply(T t)` | transform a value: `s -> s.length()` |
| `Predicate<T>` | `boolean test(T t)` | filter: `s -> s.startsWith("a")` |
| `Consumer<T>` | `void accept(T t)` | do something, return nothing: `s -> print(s)` |
| `Supplier<T>` | `T get()` | produce on demand: `() -> new Config()` |
| `BiFunction<T, U, R>` | `R apply(T t, U u)` | two inputs, one output: `(a, b) -> a + b` |

```java
Function<String, Integer> len = String::length;
Predicate<String> startsA = s -> s.startsWith("a");
Consumer<String> shout = s -> System.out.println(s.toUpperCase());
Supplier<List<String>> fresh = ArrayList::new;
BiFunction<String, Integer, String> pad = (s, n) -> s + " ".repeat(n);

// Output: len.apply("ada") = 3, startsA.test("ada") = true
```

There are siblings - `UnaryOperator<T>` is a `Function<T, T>`,
`ToIntFunction` avoids boxing, `BiPredicate`/`BiConsumer` exist - but these
five cover most real code. The rule when you're *writing* a method that takes
behavior: accept the functional interface directly (`forEach(Consumer<String>)`)
rather than a custom one-abstract-method class of your own; when the standard
five don't fit, `@FunctionalInterface` on your own interface makes the intent
checkable (the compiler errors if a second abstract method sneaks in):

```java
@FunctionalInterface
interface RowHandler {
    void handle(Row row);       // exactly one abstract method = lambda-able
}
// Output: `r -> log(r)` compiles; adding a second abstract method breaks it
```

Why interfaces at all, instead of just "any function type"? Because Java
already has a type system built around interfaces, and one method means the
compiler can check that your lambda matches it - wrong arity or wrong return
type is a compile error, not a surprise at 3 a.m.

## 11.3 Lambda syntax rules: the capture trap

You've seen parameters, `->`, expression vs block. The rule that bites
everyone is **effectively final capture**:

```java
int limit = 10;
limit = 20;                       // reassignment...
Predicate<Integer> big = n -> n > limit;   // fine — limit is effectively final? NO:
// if the variable is ever reassigned, this lambda does not compile:
// "local variables referenced from a lambda expression must be final or effectively final"
```

A lambda may *read* a local variable from its enclosing scope, but that
variable must never be reassigned after initialization (final or effectively
final). The reason is real: the lambda might run later, on another thread, or
after the method returned - the compiler won't let you capture a value that
could change under it. Fix by copying:

```java
int threshold = 20;
int limit = threshold;            // fresh variable, never reassigned
Predicate<Integer> big = n -> n > limit;   // compiles — limit is effectively final
// Output: big.test(25) = true
```

Fields are different: `this.field` is always fair game (the lambda captures
`this`, not a snapshot), which is exactly why mutating a field inside a lambda
is legal but dangerous in streams (§11.9). `final` parameters also work if you
want to state the rule out loud.

Block bodies, one more time:

```java
Function<String, String> normalize = s -> {
    String t = s.trim().toLowerCase();   // statements need braces
    return t;                            // and an explicit return
};
// Output: normalize.apply("  ADA ") = "ada"
```

Expression body, implicit return; block body, explicit `return`. Mixing them
(`n -> { doThing(n); }` where the interface returns a value) is a compile
error - the compiler counts braces, not intentions.

## 11.4 Method references: `::`

When a lambda does nothing but call one method, `::` names it directly:

```java
names.forEach(System.out::println);            // instead of n -> System.out.println(n)
names.stream().map(String::length);            // instead of s -> s.length()
List::of                                       // a constructor reference
```

Three forms, distinguished by what's on the left:

```java
// 1. static method — Class::method
Function<String, Integer> parse = Integer::parseInt;
//    (same as s -> Integer.parseInt(s))

// 2. instance method of a known object — instance::method
String prefix = "file-";
Function<String, String> addPrefix = prefix::startsWith;
//    (same as s -> prefix.startsWith(s))

// 3. instance method of the ARGUMENT — Class::instanceMethod
Function<String, Integer> len = String::length;
//    (same as s -> s.length() — the receiver is the lambda's parameter)

// plus: constructor references — Class::new
Supplier<ArrayList<String>> make = ArrayList::new;
BiFunction<String, String, String> join = String::concat;
```

The third form is the one that reads strangely until you see the equivalence:
`String::length` takes the receiver as its parameter. The disambiguation rule
is mechanical - if the target interface's first parameter matches the class,
form 3; if it's a static method, form 1; if you're binding a specific object,
form 2. The compiler picks, and when it can't (overloaded constructors), it
tells you to be explicit.

**Don't force it.** `n -> process(n)` as `this::process` is cleaner;
`n -> n.equals("x")` as `Objects.equals(n, "x")`... is a different method.
Method references are a readability win when the correspondence is obvious and
a puzzle when it isn't.

## 11.5 `Optional` done right

`Optional<T>` exists because returning `null` is a trap: nothing in the type
says "this might be missing", so every caller has to remember to check - and
one forgotten check is a `NullPointerException` three frames away. `Optional`
puts the "might be nothing" in the type:

```java
Optional<User> find(String id) {
    return users.containsKey(id)
        ? Optional.of(users.get(id))     // present
        : Optional.empty();              // explicitly nothing
}

User u = find("ada").orElseThrow(() -> new NoSuchElementException("ada"));
// Output: the user, or a throw with a nameable reason — never a bare null
```

The vocabulary, in the order you'll use it:

```java
Optional<String> name = Optional.ofNullable(input);

name.filter(s -> s.length() > 3)              // keep only if predicate passes
    .map(String::toUpperCase)                 // transform if present
    .orElse("unknown");                       // fallback value (eager)

// Output (input "ada"): "UNKNOWN"  (input null: "unknown")
```

| Method | What it does | Use when |
| --- | --- | --- |
| `map` / `flatMap` | transform the value inside, if present | chaining work |
| `filter` | keep it only if the predicate holds | narrowing |
| `orElse(v)` | the value, or `v` | fallback is **cheap** and always computable |
| `orElseGet(supplier)` | the value, or `s.get()` | fallback is **expensive** - lazy, only if empty |
| `orElseThrow()` / `orElseThrow(s)` | the value, or throw | absence is an error - the default for lookups |
| `ifPresent` / `ifPresentOrElse` | act on it, maybe with a side effect | you don't need the value back |

The `orElse` vs `orElseGet` distinction is a real cost difference:

```java
Optional<User> u = find(id);
u.orElse(loadFromDatabase());   // runs the DB query EVEN IF u is present
u.orElseGet(() -> loadFromDatabase());   // runs only when empty
// Output: first form hits the database on every call; second only on misses
```

And `get()` without a check is the bug this class exists to prevent:

```java
find(id).get();     // NoSuchElementException if empty — you've recreated null, with extra steps
```

**Why it exists: return values, not fields.** `Optional` in a field or a
parameter is an anti-pattern - it hogs memory for no benefit, breaks
serialization conventions, and every getter then has to unwrap it anyway. Use
it as a *return type* of "might not have an answer" methods (`find`,
`parse`, `first`), and use plain types everywhere else. That's the whole
design intent: one method's nullability, made visible.

## 11.6 The stream pipeline: source → operations → result

A stream is a **pipeline over data**, not a data structure. Three stages:

```
   source              intermediate ops              terminal op
┌────────────┐   filter → map → sorted → limit   ┌──────────────┐
│ list.stream│──▶ (lazy, build the recipe)  ────▶│ collect/forEach│ → result
└────────────┘                                   └──────────────┘
      │                                                 │
      └── nothing runs until the terminal op starts ────┘
```

```java
List<String> result = names.stream()
        .filter(n -> n.length() > 3)     // intermediate: returns a Stream
        .map(String::toUpperCase)        // intermediate: returns a Stream
        .sorted()                        // intermediate: returns a Stream
        .toList();                       // terminal: produces a List<String>
// Output: [GRACE]
```

Read it as a sentence: *from these names, keep the long ones, uppercase them,
sort them, give me a list.* Every intermediate operation returns a `Stream`,
so you can chain; the terminal operation (`collect`, `forEach`, `count`, …)
produces a value or a side effect and **closes the pipeline**.

**Laziness is the model, not an optimization detail.** The intermediate ops
don't touch the data when they're written - they build a description. Nothing
runs until the terminal op, and then elements flow through the whole pipeline
one at a time:

```java
Stream<String> s = names.stream()
        .peek(n -> System.out.println("filter saw " + n))   // prints only...
        .filter(n -> n.length() > 3);

System.out.println("nothing yet");   // ← this prints first: filter hasn't run

List<String> out = s.toList();
// Output:
// nothing yet
// filter saw ada
// filter saw ken
// filter saw grace
```

That's why `peek` (§11.7) can log at all, and why `filter` before `map` does
less work than the reverse - the pipeline stops at the terminal and evaluates
per element, short-circuiting where it can (`findFirst`, `anyMatch`, `limit`
need only as many elements as required).

Creating streams:

```java
Stream<String> a = Stream.of("ada", "grace", "ken");       // from values
Stream<String> b = names.stream();                          // from a collection
Stream<Integer> c = Stream.iterate(0, n -> n + 1);          // infinite: 0,1,2,...
Stream<Double> d = Stream.generate(Math::random);           // infinite: randoms
Stream<String> e = "hello".chars().mapToObj(c -> String.valueOf((char) c));

c.limit(3).forEach(System.out::print);   // 012 - bound the infinite one
// Output: 012
```

`iterate`/`generate` produce infinite streams - always bound them with
`limit` (or don't call a terminal that consumes everything) or the pipeline
never ends. And the `chars()` trick in the last line is the standard way to
turn a `String` into a stream of characters.

## 11.7 Intermediate operations

They all return a `Stream`, they're all lazy, and they come in two flavors:
**stateless** (each element handled alone - `filter`, `map`, `peek`,
`flatMap`) and **stateful** (need to know about the others - `sorted`,
`distinct`, `limit`, `skip`).

```java
List<String> names = List.of("ada", "ken", "grace", "ada", "alan");

names.stream()
     .filter(n -> n.startsWith("a"))   // keep matches
     .map(n -> n + "!")                // transform each
     .distinct()                       // drop duplicates: ada appears once
     .sorted()                         // order the survivors
     .limit(2)                         // take the first 2
     .skip(0)                          // drop the first 0 (paired with limit for ranges)
     .forEach(System::print);          // terminal — see §11.8
// Output: ada!alan!
```

The workhorse among them is **`flatMap`**: `map` is one-to-one (or
one-to-empty via `Optional`), `flatMap` is one-to-many - it maps each element
to a stream and flattens the results into one stream:

```java
List<List<String>> grouped = List.of(List.of("a", "b"), List.of("c"));

grouped.stream()
       .flatMap(inner -> inner.stream())   // lists of lists → one list
       .collect(Collectors.toList());
// Output: [a, b, c]
```

This is also how you turn `Optional` inside a pipeline into a stream of zero-or-one:
`map` + `flatMap` with `Optional::stream`. Same shape, one level of nesting
gone.

**`peek` is for debugging, not for doing.** It observes each element without
changing the pipeline - perfect for tracing which elements reach a stage:

```java
names.stream()
     .filter(n -> n.length() > 3)
     .peek(n -> System.out.println("after filter: " + n))
     .map(String::toUpperCase)
     .peek(n -> System.out.println("after map: " + n))
     .count();   // terminal
// Output:
// after filter: grace
// after map: GRACE
// 1
```

Putting side effects in `peek` and *relying* on them is a bug waiting to be
reported (the stream may skip or reorder work, especially in parallel) - do
your work in `map`/`forEach`/`collect`, and use `peek` while you're figuring
out why a stage isn't seeing what you expect.

One more: `sorted()` needs the elements to be `Comparable` (or take a
`Comparator` - `sorted(Comparator.reverseOrder())`), and for a stateful op
like `sorted` the pipeline can't emit anything until every element has
arrived. Laziness still applies - it just means "sort happens at the terminal,
in one shot".

## 11.8 Terminal operations and collectors

Terminal ops close the pipeline: they produce the result. The common ones:

| Terminal | Produces | Notes |
| --- | --- | --- |
| `forEach` / `forEachOrdered` | side effect | unordered in parallel - `forEachOrdered` keeps encounter order |
| `count` | `long` | number of elements after upstream ops |
| `collect` | anything (via a Collector) | the general-purpose finisher - §below |
| `reduce` | one value from the elements | fold: `(a, b) -> a + b` with an identity |
| `anyMatch` / `allMatch` / `noneMatch` | `boolean` | short-circuit: stop at the answer |
| `findFirst` / `findAny` | `Optional<T>` | short-circuit: stop at one element |

```java
List<Integer> nums = List.of(1, 2, 3, 4, 5);

nums.stream().filter(n -> n % 2 == 0).count();              // 2
nums.stream().anyMatch(n -> n > 4);                         // true  — stops at 5
nums.stream().allMatch(n -> n > 0);                         // true
nums.stream().findFirst();                                  // Optional[1]
nums.stream().reduce(0, Integer::sum);                      // 15  — the fold
// Output: 2, true, true, Optional[1], 15
```

`reduce` is the general shape (`identity + accumulator`), but for almost
everything you want **collectors** - the `Collectors` toolbox turns a stream
into a collection, a map, a string, or a number:

```java
record Sale(String region, String item, int amount) {}
List<Sales> sales = List.of(
    new Sales("north", "widget", 40),
    new Sales("south", "gadget", 25),
    new Sales("north", "gizmo", 60));

List<String> items = sales.stream()
        .map(Sale::item)
        .collect(Collectors.toList());                     // or .toList() (Java 16+)
// Output: [widget, gadget, gizmo]

Map<String, Integer> byRegion = sales.stream()
        .collect(Collectors.toMap(
            Sale::region,        // key
            Sale::amount,        // value
            Integer::sum));      // merge: two north sales combine
// Output: {north=100, south=25}

String names = sales.stream()
        .map(Sale::item)
        .collect(Collectors.joining(", "));                // string join
// Output: widget, gadget, gizmo

long n = sales.stream().collect(Collectors.counting());    // = .count()
// Output: 3
```

**The canonical example - group by a key:**

```java
Map<String, List<Sale>> grouped = sales.stream()
        .collect(Collectors.groupingBy(Sale::region));
// Output: {north=[north/widget/40, north/gizmo/60], south=[south/gadget/25]}

Map<String, Integer> totals = sales.stream()
        .collect(Collectors.groupingBy(
            Sale::region,
            Collectors.summingInt(Sale::amount)));
// Output: {north=100, south=25}
```

Two arguments to `groupingBy`: the key function, then what to do with each
group. That second argument is another collector - `toList()` is the default,
`summingInt`, `counting`, `joining`, `toSet` all plug in. Grouping is the
operation that replaces a hand-built `HashMap<K, List<V>>` with a counting
loop, and it's the single most useful pattern in this chapter.

`reduce` and `collect` overlap on purpose: `reduce` is for combining values
with an associative operation (sum, max), `collect` is for building results
(lists, maps, strings) where order and mutability matter. Reaching for
`collect` first is the right habit.

## 11.9 Parallel, mistakes, and when a loop wins

**Parallel streams** split the source across threads, process each chunk, and
merge - the API is identical (`stream().parallel()`), the semantics mostly
hold, but the costs are real:

```java
long fast = list.stream().filter(this::isCheap).count();          // one thread
long slow = list.stream().parallel().filter(this::isExpensive).count();
// Output: parallel wins only when per-element work is heavy AND the list is large
```

Parallel pays off when the list is **large** (tens of thousands+), the work
per element is **CPU-heavy and not trivial**, and the terminal op
**combines cheaply** (lists append, sums add). It hurts when the data is
small (splitting overhead exceeds the work), the pipeline does I/O or blocking
(each thread just waits), or you share mutable state between elements (your
bug now happens intermittently). [Chapter 13](13-concurrency.md) covers the
thread model underneath; the rule here is: **parallel is an optimization you
add after measuring, not a spelling of the same line.**

The common mistakes, most frequent first:

```java
// 1. MUTATING STATE IN A LAMBDA — the shared-state bug
int[] count = {0};                       // array to dodge effectively-final...
names.forEach(n -> count[0]++);          // legal in a sequence stream, WRONG in parallel

// 2. DOING WORK IN THE WRONG STAGE — side effects belong in the terminal
names.stream().map(n -> { save(n); return n; });   // map is for values, not side effects
names.forEach(n -> save(n));                       // do the work here instead

// 3. BLOCKING INSIDE THE PIPELINE — a stream is not a thread pool
names.parallelStream().map(this::callApi).toList();   // N threads hammering one API

// 4. FORGETTING THE TERMINAL — the pipeline never runs
names.stream().filter(n -> n.length() > 3);   // compiles, does nothing, returns a Stream
// Output: nothing — you built a recipe and never cooked it
```

And the honesty at the end of the chapter: **streams are not always the right
tool.** You reach for a loop when you need `break` (stop early without
`findFirst` gymnastics), an index (`list.get(i)` and `i + 1`), or complex
state that isn't a simple fold - a parser, a state machine, a nested loop with
early exit. The test is simple: if the stream version needs a mutable array
captured in a lambda, an `AtomicInteger`, or `peek` doing real work, you've
left the sweet spot. A `for` loop is not old-fashioned; it's the honest tool
for control flow, and streams are the honest tool for declarative
transformation. Both fit in the same codebase - the skill is knowing which
sentence you're writing.

Also remember the two structural rules from §11.6: a stream is **one-shot**
(the pipeline closes at the terminal; a second terminal throws
`IllegalStateException` - build a new stream from the source instead), and it
is **lazy** (nothing runs until you ask). Lazy and one-shot together mean the
pipeline is a recipe, not a container - which is exactly why the same
description can run on ten elements or ten million without a line changing.

## Where this shows up in real projects

1. **Transforming DTOs to views.** `list.stream().map(Dto::toEntity).collect(toList())`
   - the mapping pattern from §11.6 in every service layer.
2. **Filtering and searching.** `filter` + `findFirst` for "the first order
   matching X", `anyMatch` for "does anything match" - both short-circuit
   (§11.8).
3. **Grouping reports.** `groupingBy(Sale::region, summingInt(...))` - the
   canonical example is the actual code behind dashboards.
4. **Building strings.** `collect(joining(", "))` replaces manual
   `StringBuilder` comma management in API responses and log lines.
5. **Null-safe lookups.** Methods returning `Optional` with `map`/`filter`/
   `orElseThrow` instead of nested null checks (§11.5).
6. **Validation with `allMatch`.** "every row passed" as one readable line,
   instead of a flag in a loop.
7. **Config defaults.** `orElseGet` for expensive fallbacks - the lazy
   `orElse` distinction (§11.5) shows up the first time a "default" hits a
   database on every call.
8. **Deduplication.** `distinct()` on a stream of ids, the stream spelling of
   the `HashSet` trick from [chapter 10](10-collections-and-generics.md).

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `IllegalStateException` on the second terminal | A stream is one-shot - the first terminal closed it | Build a new stream from the source for each pipeline |
| Nothing happens; the method returns a `Stream` and your data is untouched | You forgot the terminal op - intermediate ops only build the recipe | Add `collect`/`forEach`/`count`/etc. |
| Lambda doesn't compile: "must be final or effectively final" | The captured local variable is reassigned after initialization | Copy it to a fresh variable, or capture `this` fields instead |
| `Optional.get()` throws `NoSuchElementException` | `get()` skips the emptiness check - you've recreated `null` | `orElseThrow(...)` to name the failure, or `orElse`/`orElseGet` if absence is normal |
| `orElse(loadFromDatabase())` hits the DB even when a value exists | `orElse` evaluates its argument eagerly, every time | Use `orElseGet(() -> ...)` for expensive fallbacks |
| The wrong elements (or none) reach a stage | State was mutated in a lambda, or side effects were put in `peek`/`map` | Do work in the terminal op; keep lambdas pure - especially in parallel |
| A count or sum is wrong only sometimes | Shared mutable state in a `parallel()` pipeline - races | Accumulate with `reduce`/`collect`, never with captured arrays |
| The pipeline gets slower in parallel | Small data, per-element work too cheap, or blocking I/O per element | Measure first; parallel only for large + CPU-heavy + cheap-to-combine (§11.9) |
| `map` full of `save()` calls misses rows or reorders output | `map` is a value transform, not a side-effect stage - order/skipping aren't guaranteed | `forEach(save)` or `collect` with the side effect as the terminal |
| A `for` loop full of mutable flags became an unreadable stream | Streams have no `break` or index - you forced control flow into a declarative shape | Use a loop: `break`, indices, and complex state are its job (§11.9) |

## Practice

1. Rewrite the anonymous-`Consumer` example from §11.1 as a lambda, then as a
   method reference (`System.out::println`). **Observe:** identical output,
   three lines of boilerplate removed - and the compiler still checks the
   argument type.
2. Capture a reassigned local variable in a lambda. **Observe:** the compile
   error naming "effectively final"; then copy it to a new variable and
   **Observe:** it compiles - and the lambda's value doesn't change if you
   mutate the original afterward.
3. Build a pipeline with `peek` at every stage (§11.7) and a terminal of
   `count()`. **Observe:** nothing prints until the terminal runs, then stages
   print in order, one element at a time - the laziness model made visible.
4. Call `.filter(...)` on a stream and store it without a terminal, then run
   two terminals on the saved reference. **Observe:** the first does nothing
   useful without a terminal; the second throws `IllegalStateException` -
   one-shot, proven twice.
5. Use `orElse` vs `orElseGet` with a fallback that prints when it runs
   (find an existing key both ways). **Observe:** `orElse` prints on every
   call, `orElseGet` only when the optional is empty - the eager/lazy
   difference from §11.5.
6. Take a list of objects with a category field and produce a
   `Map<category, count>` with `groupingBy(..., counting())`, then a
   `Map<category, total>` with `summingInt`. **Observe:** both replace a
   hand-written counting loop with one expression - the canonical example,
   twice.
7. Time a 5-million-element numeric pipeline (heavy `map`) as
   `.stream()` and `.parallel()`. **Observe:** parallel wins only when the
   per-element work is heavy enough to beat splitting - then add a blocking
   call inside the pipeline and **Observe:** the advantage disappears or
   errors appear.

## Questions

1. What does a lambda actually implement, and what must an interface have to
   be usable with one?
2. Name the five core functional interfaces and their single-method
   signatures. Which one returns `boolean`?
3. What is the effectively-final rule, and why does the compiler enforce it?
4. Transform `s -> s.trim()` into all three method-reference forms where each
   is valid, and say what `String::length` compiles to.
5. What is the difference between `orElse` and `orElseGet`, and why does it
   matter for an expensive fallback?
6. Describe the stream pipeline's three stages. What triggers evaluation, and
   what does laziness buy you?
7. What's the difference between `map` and `flatMap`? Give the one-to-many
   case in one line.
8. Name two situations where a plain `for` loop beats a stream, and say why.

## Answers

1. **A lambda implements a functional interface's single abstract method.**
   The interface must have exactly one abstract method (extra `default`/
   `static` methods are fine); the compiler matches the lambda's parameters
   and return type against it, so a mismatch is a compile error:

   ```java
   @FunctionalInterface
   interface RowHandler { void handle(Row row); }
   RowHandler h = r -> System.out.println(r);   // compiles — one abstract method
   ```

2. **`Function<T,R> apply(T)`, `Predicate<T> test(T) -> boolean`,
   `Consumer<T> accept(T)`, `Supplier<T> get()`, `BiFunction<T,U,R> apply(T,U)`.**
   `Predicate` is the `boolean` one - it's what `filter` takes:

   ```java
   Predicate<String> longName = s -> s.length() > 3;
   // Output: longName.test("grace") = true, longName.test("ada") = false
   ```

3. **A captured local variable must never be reassigned after it's
   initialized** (it's then "effectively final"). The lambda may run later -
   after the method returned, or on another thread - so the compiler won't
   let it capture a value that could change. Copy it to a new variable to fix
   it; fields (`this.x`) are exempt because the lambda captures `this`.

4. **`Integer::parseInt`** (static), **`prefix::concat`** (bound instance),
   **`String::length`** (receiver = the argument):

   ```java
   Function<String, String> t = String::trim;   // compiles to s -> s.trim()
   // Output: t.apply("  hi  ") = "hi"
   ```

5. **`orElse(v)` always evaluates `v`; `orElseGet(supplier)` calls the
   supplier only when the optional is empty.** For a cheap constant they're
   equivalent; for `loadFromDatabase()` the eager version queries on every
   call:

   ```java
   Optional<User> u = find(id);
   u.orElseGet(() -> loadFromDatabase());   // Output: DB hit only when find() was empty
   ```

6. **Source → intermediate ops → terminal op.** Intermediate ops (`filter`,
   `map`, …) are lazy: they only build the recipe. The terminal op triggers
   evaluation, and elements then flow through the whole pipeline one at a
   time, short-circuiting where possible - so `findFirst` stops early and
   unused pipelines cost nothing.

7. **`map` is one-to-one (element → element); `flatMap` is one-to-many: it
   maps each element to a stream and flattens them into one stream.**

   ```java
   List<List<Integer>> nested = List.of(List.of(1, 2), List.of(3));
   nested.stream().flatMap(List::stream).toList();
   // Output: [1, 2, 3]
   ```

8. **When you need `break`/early exit with complex conditions, and when you
   need an index** (or a state machine / mutable running state that isn't a
   clean fold). Streams have no `break` and no index - forcing them into
   `findFirst` gymnastics or captured mutable arrays trades a clear loop for
   an unclear pipeline. Use the loop; it's the honest tool for control flow.

## What you know now

- The lambda transformation - anonymous class to `n -> ...` - and the three
  pieces of syntax around `->`.
- The five functional interfaces, `@FunctionalInterface`, and when to write
  your own.
- The effectively-final capture rule, expression vs block bodies, and where
  side effects may live.
- Method references in all three forms, and when *not* to use `::`.
- `Optional` as a return-type tool: `map`/`filter`, `orElse` vs `orElseGet`
  vs `orElseThrow`, why `get()` is the bug, and why it never belongs on a
  field.
- The stream pipeline: source → lazy intermediate ops → terminal, creating
  streams (including `iterate`/`generate`/`chars`), every common intermediate
  and terminal op, and `flatMap`.
- Collectors - `toList`, `toMap`, `joining`, `counting`, `groupingBy` -
  including the canonical group-by-a-key example.
- Parallel streams as a measured optimization, the four classic lambda/stream
  mistakes, and the honest rule: loops still win for `break`, indices, and
  complex state.

Next: [I/O and persistence](12-io-and-persistence.md) - byte streams vs
character streams, `Path`/`Files`, buffering, and getting your data out of the
program and back in.
