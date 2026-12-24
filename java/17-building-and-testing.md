---
layout: default
title: Building and testing
parent: Java
nav_order: 17
---

# Building and testing

For sixteen chapters your code has been a file you compiled and ran. This
chapter is the step from that to a *project*: directories with meanings,
`javac` flags that stop being mysterious, the classpath explained properly
(the single most misunderstood concept in the language), and JAR files as the
unit of shipping. Then the two tools that run everything - Maven and Gradle -
and why the industry invented dependency management in the first place.

Second half: tests. Why they pay rent, how a JUnit 5 test is actually
structured and discovered, what mocking is honestly for, the test pyramid,
and CI - the machine that runs it all on every push. We close with one
paragraph on modules, so `module-info.java` stops looking like a mystery file.

This is the last chapter. The path after it is simple: build one real thing,
then read other people's code with these seventeen chapters in your head.

## 17.1 From one file to a project

The moment code stops being an experiment, it needs a layout. The layout is
not arbitrary - every tool on earth assumes it:

```
orders/
├── pom.xml  (or build.gradle)
├── src/
│   ├── main/java/com/example/orders/
│   │   ├── Order.java
│   │   ├── OrderService.java
│   │   └── Main.java
│   └── test/java/com/example/orders/
│       ├── OrderServiceTest.java
│       └── MainTest.java
└── target/  (Maven)  or  build/  (Gradle)   ← outputs, disposable
```

Two rules explain the whole tree:

- **`src/main/java` is your program. `src/test/java` is your tests.** The
  tooling compiles the first into the artifact you ship and the second only
  when you ask for tests. Tests never leak into your JAR.
- **Package names are directory paths** (`com.example.orders` →
  `com/example/orders/`), inherited from the very first chapter's rule that
  packages are namespaces ([chapter 1](01-what-java-actually-is.md)). The
  compiler enforces it: a file declaring `package com.example.orders;` must
  live in that folder, and types you want visible across packages must be
  `public`.

Why tests live in a parallel tree instead of beside their classes: production
classloaders must never see test code, test dependencies (JUnit, Mockito)
must never end up in the shipped artifact, and "where is the test for this?"
has one answer. `target/` and `build/` are regenerable - delete them freely,
never edit them, never commit them.

## 17.2 `javac` and `java` on the command line

You should run both by hand at least once, because every build tool is a
wrapper around them:

```bash
javac -d out -cp "lib/*" --release 17 src/main/java/com/example/orders/Main.java
java  -cp out com.example.orders.Main
```

The flags that matter:

- **`-cp` (alias `-classpath`)** - where to find classes you didn't compile
  yourself. Everything you `import` that isn't in the JDK must be reachable
  through it. The whole of §17.3.
- **`-d out`** - where to put `.class` files. Without it they land beside
  your sources, polluting the tree; with it, `out/` mirrors your package
  structure (`out/com/example/orders/Main.class`). This one flag is why the
  package-equals-directory rule is practical.
- **`--release 17`** - compile against Java 17's API and bytecode even if
  your JDK is newer. It stops you from accidentally using a Java 21 method
  that doesn't exist on the runtime your server has. This is the flag to
  always have.
- **Module path** - `--module-path` is the JPMS sibling of `-cp`, mentioned
  once here and explained in §17.9. On the classpath, you'll never need it.

Running is the second command: `java` takes the *fully qualified* class name
(`com.example.orders.Main`, with dots, not slashes, not a file path), not the
`.class` file. The JVM locates it via the classpath, verifies it, and calls
`main`. `-cp` must be repeated on the `java` command - it is not remembered
from `javac`.

## 17.3 The classpath, explained properly

The classpath is an **ordered list of places to look for classes**: directories
of `.class` files and JAR files (which are just zips of the same). When the
JVM needs `com.example.orders.Order`, it walks the list left to right and
takes the first hit:

```
java -cp "out:lib/guava-33.jar:lib/*" com.example.orders.Main

what the JVM does for com/example/orders/Order.class:

  out/                          ← 1. found! use it, stop looking
  lib/guava-33.jar!/...         ← 2. (would be next)
  lib/anything-else.jar!/...    ← 3. (and next)
  JDK modules                   ← 4. (last resort: java.base etc.)

  nothing matched ──▶ ClassNotFoundException / NoClassDefFoundError
```

The rules, each with a body count attached:

- **Order matters - first match wins.** Two jars containing
  `com.google.common.collect.ImmutableList`? The earlier one on the
  classpath silently wins, and the difference between them becomes a
  production mystery. On Windows the separator is `;`, on Linux/macOS it's
  `:`.
- **The wildcard `lib/*`** expands to every `.jar` in `lib/` - but only jars,
  not subdirectories, and the order *within* the expansion is unspecified.
  Fine for apps, dangerous for anything where jar order decides behavior.
- **The classpath is not transitive.** Putting `out` on the classpath does
  not bring `out`'s dependencies; every jar needed at runtime must be listed.
  This is the problem build tools exist to solve (§17.5).
- **"Class not found" vs "no class definition found" - the distinction:**

  | Error | Thrown by | Means |
  | --- | --- | --- |
  | `ClassNotFoundException` | your code / a lookup (`Class.forName`, JDBC) | someone asked for a class *by name* and the string didn't resolve |
  | `NoClassDefFoundError` | the JVM, while running | your code compiled against a class that isn't there *now* - a missing jar at runtime, or a class whose static initializer already failed |

  So: a typo'd driver string is `ClassNotFoundException`; shipping a JAR
  without its dependency is `NoClassDefFoundError`. Both read "class not
  found" in casual speech, and both get fixed in completely different places.

## 17.4 JARs: how Java ships

A JAR is a ZIP with a manifest. Making one from `out/`:

```bash
jar --create --file orders.jar --main-class com.example.orders.Main -C out .
java -jar orders.jar
```

- **`--create`** packs the directory (`-C out .` says "cd into out first").
- **`--main-class`** writes `Main-Class: com.example.orders.Main` into the
  manifest (`META-INF/MANIFEST.MF`). That line is the only reason
  `java -jar orders.jar` knows what to run - the flag doesn't take a class
  name because the jar already carries it.
- **`java -jar` ignores `-cp` entirely.** Adding `-cp lib/*` alongside
  `-jar` silently does nothing on most platforms; the classpath for a
  `-jar` launch comes from the manifest's `Class-Path` entry. This is a
  rite-of-passage bug: everything works with `java -cp`, nothing works with
  "the way we ship".

A library JAR has no `Main-Class` - it's meant to be *on someone else's*
classpath, not run. And a JAR is not an executable in the OS sense; it's a
bundle the JVM knows how to read. That's the whole format: classes, a
manifest, and convention.

## 17.5 Maven: the convention machine

Maven's pitch: **the build is the same for every project, so any Java
developer can build any Java project.** You describe *what*, Maven does
*how*, and the price is its configuration file:

```xml
<project>
  <groupId>com.example</groupId>          <!-- your org -->
  <artifactId>orders</artifactId>          <!-- this project -->
  <version>1.0.0</version>                <!-- this revision -->

  <!-- coordinates = groupId:artifactId:version, how everything is found -->

  <dependencies>
    <dependency>
      <groupId>com.google.guava</groupId>
      <artifactId>guava</artifactId>
      <version>33.0.0-jre</version>
    </dependency>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <version>5.10.2</version>
      <scope>test</scope>                 <!-- only on the test classpath -->
    </dependency>
  </dependencies>
</project>
```

Read it as a shipping manifest: coordinates identify exactly one artifact in
the world (and in Maven Central), dependencies are what it needs, and
`<scope>test</scope>` keeps JUnit out of your production JAR - the classpath
hygiene from §17.1, enforced.

Maven runs a **lifecycle of phases**, in order, and you invoke the phase you
want to go up to:

```
compile ──▶ test ──▶ package ──▶ verify ──▶ install ──▶ deploy
  │           │          │
  │           │          └─ jar your code into target/orders-1.0.0.jar
  │           └─ compile + run tests from src/test/java (Surefire)
  └─ compile src/main/java against dependencies
```

The three you'll type daily:

```bash
mvn test        # compile, run every test in src/test/java
mvn package     # tests + build the JAR
mvn -q compile  # just check it compiles
```

Maven also *is* the standard layout from §17.1 - that tree isn't Maven's
opinion, it's the convention Maven popularized, and Gradle, Ant, and every
IDE adopted it too. Learn the layout and you've learned most of every build
tool.

## 17.6 Gradle, and why dependency management exists

Gradle is the competitor that won the modern era: same layout, same
lifecycle idea, but the build script is real code (Groovy or Kotlin), so it
can do anything:

```groovy
plugins { id 'java' }

repositories { mavenCentral() }

dependencies {
    implementation 'com.google.guava:guava:33.0.0-jre'
    testImplementation 'org.junit.jupiter:junit-jupiter:5.10.2'
}
test { useJUnitPlatform() }
```

The string `'group:artifact:version'` is the same triple as Maven's XML,
compressed. What teams like: **incremental builds** (only recompile what
changed), a **Docker-style wrapper** (`./gradlew build` runs the pinned
Gradle version even if nobody installed Gradle - the wrapper is committed to
the repo, so every machine and CI runner builds identically), and scripts
that can express "compile only the modules this service needs" without
fighting a lifecycle.

Now the actual hard problem both tools solve - **why dependency management
exists**:

- **Transitive dependencies.** Guava needs Error Prone; your app needs
  Guava. You declare Guava; the tool pulls Guava *and everything Guava
  declares*, recursively. Hand-managed classpaths mean manually downloading
  a tree of jars, and one missing entry is a `NoClassDefFoundError` at 2 a.m.
- **Version conflicts.** Two libraries depend on different versions of
  `commons-io`. The tool picks one (Maven: nearest-wins; Gradle: newest by
  default) and the other silently rides along - which is why "it works on my
  machine" sometimes means "my machine resolved a different version". Check
  the resolved graph (`mvn dependency:tree`) before blaming the code.
- **Reproducibility.** Lockfiles and the wrapper pin the full graph, so a
  build in March does what the build in January did. A build that depends on
  what happened to be on the internet that day isn't a build.

## 17.7 Why tests pay rent, and the shape of a JUnit 5 test

A test is a **machine-checkable claim about your code**: it compiles, runs,
and either passes or fails - no interpretation, no demo. That's the rent it
pays: a test you wrote at 2 a.m. still runs at 9 a.m. on someone else's
machine, catching the refactor that broke it before your users do. Tests are
also the cheapest documentation that can't go stale - `rejectsEmptyOrder` is
a requirement, executable, next to the code that implements it.

Here's a complete test file:

```java
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;

class OrderServiceTest {

    OrderService service;

    @BeforeEach
    void setUp() { service = new OrderService(); }   // fresh object per test

    @Test
    void totalSumsLineItems() {
        service.add("book", 12.50);
        service.add("pen", 1.50);
        assertEquals(14.00, service.total(), 0.0001);   // delta for doubles
    }

    @Test
    void rejectsEmptyOrder() {
        assertThrows(IllegalArgumentException.class,
                     () -> service.total());           // the exception IS the result
    }

    @Test
    @Disabled("blocked on API v2 - see ticket 482")
    void appliesLoyaltyDiscount() { /* ... */ }
}
```

The anatomy:

- **`@Test` marks a test method**; `@BeforeEach` runs before *every* test, so
  each test gets a fresh object and no test sees another's leftovers. (There's
  also `@BeforeAll` for once-per-class setup, and `@AfterEach`/`@AfterAll` for
  teardown.)
- **Assertions do the claiming:** `assertEquals(expected, actual)` (put the
  expected first - failure output reads right), `assertTrue`/`assertFalse`,
  `assertThrows` for exception contracts, and always pass a `delta` when
  comparing doubles.
- **Name tests after behavior, not methods:** `totalSumsLineItems`, not
  `test1` or `testTotalMethod`. The name is the spec; a failing test named
  `handlesEdgeCase3` tells you nothing at 2 a.m.
- **`@Disabled` with a reason** beats deleting a test you'll need again.

How they're discovered ties straight back to [chapter 15](15-annotations-and-reflection.md):
the runner scans your test classes, reads `@Test` and `@BeforeEach` via
reflection, and invokes them from strings - which is exactly why a test
method missing `@Test`, or having the wrong signature, doesn't fail, doesn't
error, and *silently never runs*. If your test "does nothing", suspect the
annotation before suspecting the JVM.

## 17.8 Running tests, mocking, and the test pyramid

**Running them** - three doors, one engine:

```bash
mvn test          # Maven: Surefire compiles src/test/java and runs JUnit
./gradlew test    # Gradle: the test task, same engine, incremental
```

Or the IDE: a green/red gutter icon next to each test, run one or run the
class. All three end at the same place - the JUnit platform executing your
methods and reporting pass/fail. CI runs the same command you do (§17.9), so
"works on my machine" stops being a category.

**Mocking, one honest paragraph.** Some collaborators are unusable in a fast
unit test: a payment gateway that charges real money, a database that isn't
running, an API with 400ms latency. Mockito stands in for them - you declare
the collaborator a mock and script its answers:

```java
@Mock WarehouseClient warehouse;                    // the collaborator

when(warehouse.check("isbn-123")).thenReturn(3);    // its scripted answer

service.order("isbn-123");                          // your code runs against the fake
verify(warehouse).reserve("isbn-123");              // and here's what you claim it did
// Output: test passes without touching the real warehouse
```

Use it for slow, external, or nondeterministic collaborators - that's the
honest use. The dishonest use is mocking your own domain objects until the
test only verifies that you can set up mocks: those tests break on every
harmless refactor and protect nothing. If a mock's script is longer than the
code under test, replace the mock with a real object.

**The test pyramid**, because the three kinds of tests are not equal:

```
        ╱ e2e ╲            few, slow, flaky-est: full app through a browser
       ╱────────╲          one broken dependency breaks everything
      ╱integration╲        moderate: real database, real HTTP, your app
     ╱──────────────╲      slower, catches wiring mistakes
    ╱   unit tests    ╲    many, fast, isolated: one class, no I/O
   ╱────────────────────╲  seconds to run, failures point at one line
```

The shape matters more than the counts: **fast tests get run often, slow
tests get skipped.** A suite of 2,000 unit tests runs in seconds and becomes
a habit; an e2e-only suite takes twenty minutes and nobody waits for it. Aim
for a wide base of unit tests, a solid middle of integration tests against
real infrastructure (Testcontainers, an embedded server), and a thin top of
end-to-end journeys that prove the wiring, not the logic.

## 17.9 CI, and one honest paragraph on modules

**Continuous integration** is the practice of running the build and the whole
test suite on every push, on a machine that isn't yours:

```yaml
# the shape of every CI config, in five lines
on: [push, pull_request]
steps:
  - checkout
  - setup JDK 17
  - run: mvn -B verify        # or ./gradlew build
```

A green check means: it compiles, tests pass, the artifact builds - on a
clean machine with a pinned toolchain. That's it. The discipline it buys is
real: merges break loudly and immediately instead of quietly for two weeks,
and "it works on my machine" dies on the first run. Start with one job -
build + test on push - before reaching for deployment pipelines; the first
five minutes of feedback are worth more than the next five stages.

**Modules (`module-info.java`), one honest paragraph.** JPMS is the
classpath's stricter sibling: a file at the root of your source tree that
names your module, lists what it `requires`, and says which packages it
`exports` to the world:

```java
module com.example.orders {
    requires com.google.guava;          // explicit dependencies, no silent classpath
    exports com.example.orders.api;     // only this package is public to other modules
}
```

It solves real problems - no more split packages, no more reflecting into
things you don't own (the wall behind [chapter 15](15-annotations-and-reflection.md)'s
`InaccessibleObjectException`, and the reason JDK internals closed), and
dependencies stated once instead of inferred from a classpath someone built by
hand. And yet most production codebases still don't use it: the entire
classpath world keeps working, many libraries still aren't modularized, and
the migration cost lands on you for a benefit your app may never need. Learn
to *read* `module-info.java`, keep your libraries on the classpath until
you have a concrete encapsulation or packaging need, and don't adopt modules
on faith.

## Where this shows up in real projects

1. **Every repository you clone** starts with `src/main/java` and
   `src/test/java` - §17.1 is why you can be productive in an unfamiliar
   codebase before reading a line of it.
2. **"Works on my machine" bugs** are classpath bugs: a jar present locally,
   missing in the artifact; a version resolved differently on someone else's
   machine. §17.3's two error types tell you which one you have.
3. **First day on a team** is `mvn test` or `./gradlew build` - one command
   that compiles everything and runs the suite, same as CI will.
4. **Adding a dependency** is a three-line edit in `pom.xml` or
   `build.gradle` - and a look at `dependency:tree` when versions collide.
5. **Reviewing a PR** leans on the suite: red CI blocks the merge, green
   means the claims in §17.7 still hold.
6. **Shipping a service** is `mvn package` producing a JAR with a manifest,
   then `java -jar` on a server - the two commands of §17.4, unchanged since
   1996.
7. **A test that never runs** is the silent failure of §17.7 - check the
   `@Test` annotation and the method signature first, always.
8. **Performance and memory incidents** (chapter 16) get diagnosed with the
   same discipline testing teaches: measure, reproduce, then change one
   thing.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `ClassNotFoundException` for a class you can see in the source | It's on the compile classpath but not the runtime classpath - or the `-cp` was given to `javac` only | Repeat `-cp` on the `java` command; verify the class file exists in `out/` |
| `NoClassDefFoundError` when shipping the JAR | A dependency jar wasn't bundled/listed, or a static initializer already failed | Check the runtime classpath (`Class-Path` manifest), read the *first* exception in the log |
| `-cp` flags silently ignored | `java -jar` doesn't take a classpath argument | Put dependencies in the manifest's `Class-Path`, or launch with `java -cp` instead of `-jar` |
| Two different versions of the same library behave inconsistently | Classpath order decided which jar wins - first match, silently | Run `mvn dependency:tree`, align versions or exclude the loser |
| A test runs but asserts nothing | Missing `@Test`, wrong method signature, or an early `return` - the runner skips it | Give it `@Test`, `void`, no parameters; trust but verify with a deliberately failing assertion |
| Tests pass alone, fail together | Shared static state or missing `@BeforeEach` - one test's leftovers reach the next | Fresh objects per test; no mutable statics in test code |
| Every refactor breaks a pile of tests | Over-mocking: tests coupled to implementation details | Mock only slow/external collaborators; test behavior, not interactions |
| JUnit ends up inside the production JAR | Test dependency declared without `test` scope | `<scope>test</scope>` / `testImplementation` |
| `jar` builds fine, double-clicking does nothing | A JAR with no `Main-Class` isn't runnable | `--main-class com.example.Main` at creation, or run with `java -cp` |
| CI passes, local build fails (or vice versa) | Different JDK, different tool version, stale `target/` | Pin the JDK (`--release`, CI's `setup JDK`), use the Gradle wrapper, build clean |

## Practice

1. Create the §17.1 layout by hand, compile with
   `javac -d out --release 17 src/main/java/com/example/Main.java`, and run
   `java -cp out com.example.Main`. **Observe:** `out/` mirrors your package
   directories exactly - the `-d` flag and the package rule made visible.
2. Compile with `-d out`, then deliberately break a package line (declare
   `package wrong.path;`). **Observe:** a compile error demanding the file
   match its directory - packages and paths are the same rule.
3. Put two different versions of a class on the classpath in a specific
   order, run, then swap the order. **Observe:** the class that loads changes
   with the order - first match wins, no warning, no error.
4. Make a JAR with and without `--main-class`, run each with `java -jar`.
   **Observe:** with it, your `main` runs; without it,
   `no main manifest attribute` - the manifest is the whole mechanism.
5. Write the `OrderServiceTest` from §17.7 (against your own tiny class),
   delete one `@Test` annotation, run the suite. **Observe:** that test
   vanishes from the results while everything stays green - silence, not
   failure, is what an unannotated test looks like.
6. Make a test fail on purpose, then fix the code instead of the assertion.
   **Observe:** the failure message names expected vs actual and points at
   the assertion line - read it before touching anything.
7. Add a dependency to `pom.xml` or `build.gradle`, build, then remove it
   from the file and build again. **Observe:** the tool downloads the jar on
   first build and the compile fails on the second - transitive resolution
   and its absence, felt directly.

## Questions

1. What goes in `src/main/java`, what goes in `src/test/java`, and why must
   the two never mix?
2. What do `javac -d` and `javac -cp` each do, and why must `-cp` be repeated
   on the `java` command?
3. Describe classpath resolution in one sentence, including what "first match
   wins" implies for duplicate classes.
4. What's the difference between `ClassNotFoundException` and
   `NoClassDefFoundError`?
5. What does `Main-Class` in a JAR's manifest do, and what happens to `-cp`
   when you launch with `java -jar`?
6. Name Maven's three everyday phases in order, and what each produces.
7. Why do dependency tools exist? Name the transitive-dependency and
   version-conflict problems in your own words.
8. Why does a test method without `@Test` pass silently instead of failing?
   What does that reveal about how runners discover tests?

## Answers

1. **`src/main/java` holds production code; `src/test/java` holds tests.**
   The split keeps test classes and test-only dependencies (JUnit, Mockito)
   out of the shipped artifact, gives every tool one convention to follow,
   and answers "where's the test?" with one directory.

   ```text
   src/main/java/com/example/Order.java   → compiled into orders.jar
   src/test/java/com/example/OrderTest.java → compiled only when testing
   // Output: the JAR contains Order.class and no OrderTest.class
   ```

2. **`-d out` sets the output root for `.class` files** (mirroring package
   directories); **`-cp` lists where to find classes you didn't compile** -
   your dependencies. `java` doesn't remember `javac`'s flags, so the runtime
   classpath must be given again or nothing you depend on is findable.

   ```bash
   javac -d out -cp lib/guava.jar src/Main.java
   java  -cp "out:lib/guava.jar" com.example.Main
   # Output: both steps need the classpath — they are separate processes
   ```

3. **The JVM walks the classpath left to right and loads the first matching
   `.class`.** "First match wins" means two jars with the same class produce
   no error and no warning - the earlier one silently defines reality, which
   is why duplicate/version-conflict bugs are so hard to see.

   ```text
   -cp "out:old.jar:new.jar"
   com/example/Foo.class found in old.jar → new.jar is never consulted
   // Output: old.jar's version runs, regardless of which you meant
   ```

4. **`ClassNotFoundException` is thrown by a lookup that was asked for a
   class by name** (a string didn't resolve); **`NoClassDefFoundError` is the
   JVM failing to load a class your compiled code requires** - typically a
   missing dependency jar at runtime, or a class whose static initializer
   already blew up. One is a question that got a wrong answer; the other is a
   broken runtime.

   ```java
   Class.forName("com.missing.Thing");   // Output: ClassNotFoundException
   // a jar removed after compiling → Output: NoClassDefFoundError at the call site
   ```

5. **`Main-Class` tells `java -jar` which class to run** - that's the entire
   mechanism, written into `META-INF/MANIFEST.MF`. And **`java -jar` ignores
   `-cp`**: dependencies must come from the manifest's `Class-Path` entry, or
   you launch with `java -cp` and name the class yourself.

   ```bash
   jar --create --file app.jar --main-class com.example.Main -C out .
   java -jar app.jar                    # runs com.example.Main
   java -jar app.jar -cp other          # Output: -cp silently ignored
   ```

6. **`compile`** (sources → `.class` against dependencies), **`test`**
   (compile and run `src/test/java` via Surefire), **`package`** (tests plus
   a JAR in `target/`). Each phase includes the ones before it - `mvn package`
   always runs `compile` and `test` first.

   ```bash
   mvn package
   # Output: Compiling ... → Running tests ... → Building jar target/orders-1.0.0.jar
   ```

7. **Because manually maintaining a graph of jars doesn't scale.**
   Transitive dependencies mean declaring *your* dependency pulls *theirs* -
   a tree no one wants to download by hand. Version conflicts mean two
   libraries want different versions of the same jar, and something must pick
   one - which is why tools resolve the graph, record it (lockfiles), and can
   show you what actually won (`mvn dependency:tree`).

   ```bash
   mvn dependency:tree
   # Output: com.example:orders
   #          +- com.google.guava:guava:33.0.0-jre
   #            +- com.google.errorprone:error_prone_annotations:2.x
   ```

8. **Because test discovery is annotation-driven and reflective** (chapter
   15): the runner scans for methods marked `@Test` and invokes them by
   name. An unmarked method isn't a failed test - it isn't a test at all, so
   it never appears in the results. Green with fewer tests than you think is
   the symptom; count the executed tests.

   ```java
   void totalSumsLineItems() { assertEquals(1, 1); }        // no @Test
   @Test void realTest() { assertEquals(1, 1); }
   // Output: 1 test executed — the unmarked method ran nowhere
   ```

## What you know now

- The standard project layout - `src/main/java`, `src/test/java`,
  regenerable `target/` - and why every tool assumes it.
- `javac`/`java` by hand: `-d`, `-cp`, `--release`, and repeating the
  classpath at runtime.
- The classpath as an ordered search: first match wins, wildcards, no
  transitivity, and `ClassNotFoundException` vs `NoClassDefFoundError`.
- JARs as zipped class directories with a manifest - `Main-Class`,
  `java -jar`, and the `-cp` it ignores.
- Maven's coordinates, dependencies, and compile → test → package lifecycle;
  Gradle's scriptable equivalent and the wrapper that pins it - plus the
  transitive-dependency and version-conflict problems both solve.
- Tests as executable claims: JUnit 5 anatomy (`@Test`, `@BeforeEach`,
  assertions, behavior-first names), why discovery is reflective, mocking
  used honestly, the test pyramid, and CI running it all on push.
- JPMS `module-info.java` - what it solves, and why waiting to adopt it is
  the reasonable default.

That's the path: language, objects, real work, the advanced layer, and now
the project around it. What to do next is short: build one real service -
something with a database, a dependency, tests, and a CI badge - end to end,
because that's where all seventeen chapters start talking to each other. Then
read other people's code: a well-built open-source project will show you
every pattern here used at a scale you can't fake. Keep a scratch file, keep
breaking things on purpose.

Next: [What Java actually is](01-what-java-actually-is.md) - the full circle:
reread chapter 1 with everything you know now.
