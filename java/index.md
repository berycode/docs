---
layout: default
title: Java
parent: Home
nav_order: 2
has_children: true
permalink: /java/
---

# Java — from zero to dangerous

Java is the language that pays the bills in the most places on earth: banks,
android, big data, backends that outlive the company that wrote them. The syntax
you can learn in a week. The mental models — the object contract, the exception
hierarchy, the collections library, what the JVM actually does with your objects —
take longer, and they're what separate people who can write a class from people
who can read a stack trace and know exactly what broke.

This is the complete path, basic to advanced. Read in order the first time.

## The path

### Foundations

1. **[What Java actually is](01-what-java-actually-is.md)** — where bytecode
   comes from, what the JVM does with it, and the anatomy of the smallest
   program that runs.
2. **[Types and variables](02-types-and-variables.md)** — the eight primitives,
   `String`, what "everything is an object" quietly costs you, and the
   conversion rules that decide what `1 + 2.0` means.
3. **[Operators and expressions](03-operators-and-expressions.md)** — arithmetic,
   comparison, logic, the ternary, precedence that actually matters, and the
   string-concatenation trap in `+`.
4. **[Control flow](04-control-flow.md)** — `if`, `switch` (both syntaxes), the
   four loops, `break`/`continue`, and why the compiler's definite-assignment
   rules exist.

### Objects

5. **[Arrays and strings](05-arrays-and-strings.md)** — fixed-size arrays,
   `String` immutability, `StringBuilder`, and the difference between `==` and
   `.equals()` that interviews keep asking about.
6. **[Objects and classes](06-objects-and-classes.md)** — fields, methods,
   constructors, `static`, overloading, encapsulation, and how to build an
   immutable class that stays immutable.
7. **[Inheritance and polymorphism](07-inheritance-and-polymorphism.md)** —
   `extends`, overriding, abstract classes, the `Object` methods you're supposed
   to override together, and `instanceof` pattern matching.
8. **[Interfaces and composition](08-interfaces-and-composition.md)** — what an
   interface really guarantees, default methods, enums, and the
   composition-over-inheritance argument with the receipts.

### Doing real work

9. **[Exceptions and error handling](09-exceptions-and-error-handling.md)** —
   checked vs unchecked, the hierarchy, try-with-resources, custom exceptions,
   and the difference between handling an error and swallowing it.
10. **[Collections and generics](10-collections-and-generics.md)** — `List`,
    `Set`, `Map`, iterators, generics that actually check at compile time, and
    which collection to reach for and why.
11. **[Lambdas and streams](11-lambdas-and-streams.md)** — functional
    interfaces, method references, the Stream pipeline, collectors, and
    `Optional` used the way it was meant to be.
12. **[I/O and persistence](12-io-and-persistence.md)** — byte vs character
    streams, `Path`/`Files`, buffering, serialization, and getting data out of
    your program and back in.

### The advanced layer

13. **[Concurrency](13-concurrency.md)** — threads, executors, locks,
    `volatile`, deadlocks you can see coming, concurrent collections, and
    virtual threads.
14. **[Modern Java features](14-modern-java-features.md)** — `var`, text blocks,
    switch expressions, records, sealed classes, and pattern matching: the Java
    that stopped being verbose.
15. **[Annotations and reflection](15-annotations-and-reflection.md)** —
    writing your own annotations, reading classes at runtime, and where the
    framework magic you use every day actually lives.
16. **[JVM memory and performance](16-jvm-memory-and-performance.md)** — stack
    vs heap, what the garbage collector really does, leaks that aren't leaks, and
    measuring before you optimize.
17. **[Building and testing](17-building-and-testing.md)** — classpath, `javac`,
    Maven, Gradle, JUnit, and the project layout that keeps a codebase alive.

## Suggested rhythm

Read a chapter with a scratch file open beside you — a single `Main.java` you
recompile after every example. Every chapter has a Practice section with things
to run and break on purpose. That loop is the whole trick.

When a chapter says *"the gotcha that bites everyone"* — believe it. Those boxes
exist because the author got bitten by each one, most of them twice.
