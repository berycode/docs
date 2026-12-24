---
layout: default
title: Annotations and reflection
parent: Java
nav_order: 15
---

# Annotations and reflection

You have been writing annotations since your first class - `@Override` above
every method you meant to override, and probably nothing else. This chapter
explains what that thing actually is: a note attached to your source that the
compiler, the JVM, or a tool reads, and that does nothing on its own. Then we
meet the family that reads notes back at runtime.

That second half is reflection: the API for asking a running program about
itself - which classes exist, which methods they carry, which fields they
hold, and then calling all of it from strings. It is how frameworks do things
that look like magic, and it has a real cost: every check the compiler used to
do for you becomes a check that happens at 3 a.m. in production, or doesn't
happen at all.

Two kinds of readers can use this chapter. If you *use* frameworks, half the
magic you depend on every day is annotation-plus-reflection, and this is where
it stops being magic. If you write tools or libraries, this is where you learn
to give your users a way to declare intent without editing your source. Either
way the rule at the end is short: annotations declare, reflection inspects,
business logic does neither.

## 15.1 What an annotation actually is

An annotation is metadata about your code - a structured note that some other
program reads. The note itself never changes what your code does:

```java
class Square extends Shape {
    @Override
    public double area() { return side * side; }    // compiles

    @Override
    public double arrea() { return side * side; }   // ERROR: method does not override
}
```

That typo is the entire justification for `@Override`. Without the
annotation, `arrea()` is a brand-new method that nothing ever calls, your
override silently stops overriding, and the bug ships. With it, `javac` checks
the contract at compile time. Nothing at runtime changed - the annotation was
consumed during compilation and thrown away.

The structural facts, because they explain everything that follows:

- You declare one with `@interface`, not `interface`. It's a special kind of
  interface with no method bodies.
- Members look like methods: `String path();`, optionally with a `default`.
- Member values must be compile-time constants: strings, primitives,
  `Class<?>`, enums, other annotations, and arrays of those. No `new`, no
  lambdas, no method calls.
- Every annotation implicitly extends `java.lang.annotation.Annotation`. You
  never write that, but it's why they can be stored and queried uniformly.

A note can live in three places, and which one answers "how long does this
survive":

1. **In the source, during compilation** - that's `@Override`. Once `javac`
   finishes, it's gone.
2. **In the `.class` file** - for tools that read bytecode without running it.
3. **In the running JVM** - readable through reflection. That's how a test
   runner finds your `@Test` methods.

## 15.2 The built-in annotations you already use

Five annotations do most of the work you'll ever need from the standard
library:

```java
@FunctionalInterface
interface Formatter {
    String format(Object value);          // exactly one abstract method

    default String wrap(Object v) { return "[" + format(v) + "]"; }
    // default methods don't count against the single-abstract-method rule
}

class LegacyApi {

    @Deprecated(since = "2.1", forRemoval = true)
    String oldEndpoint() { return "/v1/users"; }    // javac warns at every use site

    @SuppressWarnings("unchecked")
    @SuppressWarnings("rawtypes")
    List<String> rawCast(Object box) { return (List<String>) box; }  // hush, narrowly

    @SafeVarargs
    final <T> List<T> ofAll(T... items) { return List.of(items); }   // your promise
}
```

What each one is for:

- **`@Override`** - a compile-time signature check. Cheapest bug catcher in
  the language. Put it on every override, every time; it costs nothing and it
  catches typos like the one in §15.1.
- **`@Deprecated`** - a warning for humans and tools. `since` and
  `forRemoval` tell consumers whether this is "avoid, still supported" or
  "this is leaving, plan now". The warning appears at each *use* site, not at
  the declaration, which is where you can act on it.
- **`@SuppressWarnings`** - you telling the compiler "I know, move on". It's
  stringly typed, so a typo like `@SuppressWarnings("uncheckd")` silently
  suppresses nothing and you'll never know. Its scope is the annotated element
  - one method, one field, one class. Fix the root cause first; reach for this
  when the cause is out of your hands.
- **`@FunctionalInterface`** - a compile-time check that the interface has
  exactly one abstract method, so a lambda can target it. Add a second abstract
  method later and you get an error at the interface instead of a confusing one
  at every lambda.
- **`@SafeVarargs`** - a promise. Generic varargs (`T...`) can hide heap
  pollution, and the compiler warns at every call site. This annotation
  suppresses those warnings based on your guarantee that you don't do anything
  unsafe inside. It's only allowed on `final`, `static`, or `private` methods
  and constructors - precisely the places where the body can't be overridden to
  break the promise.

## 15.3 Meta-annotations: who can attach one, and how long it lives

A meta-annotation is an annotation on an annotation. Two of them do most of
the work.

`@Target` decides *where* you may attach yours:

```java
@Target({ElementType.METHOD, ElementType.TYPE})   // methods and classes only
public @interface Route { /* ... */ }
```

Drop the `@Target` line and your annotation can go anywhere - including places
it makes no sense. With it, putting `@Route` on a field is a compile error at
the exact spot you made the mistake. That's the whole philosophy: annotations
are for declaring intent, and declaring it precisely is how the compiler keeps
helping you.

`@Retention` decides *how long* it survives, and this table is the one to
memorize:

| Retention | In the `.class` file? | Readable at runtime? | Who reads it | Examples |
| --- | --- | --- | --- | --- |
| `SOURCE` | no | no | the compiler, annotation processors | `@Override`, `@SuppressWarnings` |
| `CLASS` (the default) | yes | no | offline bytecode tools, code generators | `@Deprecated`, most marker annotations |
| `RUNTIME` | yes | yes | reflection in a running program | `@Test`, `@Autowired`, your `@Route` |

The default is the trap. Forget `@Retention` entirely and you get `CLASS` -
the annotation compiles beautifully, sits in the `.class` file, and every
`getAnnotation()` call at runtime returns `null`. Your framework registers
zero routes, zero tests, zero beans, and prints no error. You'll meet this
again in §15.5.

Two more you'll see in other people's code:

- `@Documented` - include this annotation in the generated Javadoc, so readers
  of your API can see it on the elements it marks.
- `@Repeatable` - allows the same annotation more than once on one element
  (`@Route` for GET *and* POST on the same method). Without it, duplicates are
  a compile error.

## 15.4 Writing your own annotation

Here is a small one worth building, because it's the pattern half the
frameworks in your project use - a route marker for a toy web router:

```java
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface Route {
    String path();                          // required - no default
    String method() default "GET";          // optional - defaults to GET
}
```

And its use:

```java
public class UserController {

    @Route(path = "/users")
    public String list() { return "[{\"id\":1}]"; }

    @Route(path = "/users", method = "POST")
    public String create() { return "{\"id\":2}"; }
}
```

Read the declaration like an API contract: `path` has no default, so
`@Route` alone fails to compile with "missing required value"; `method` has
one, so the first method is a GET route without saying so. `@Target(METHOD)`
refuses to let anyone put it on a class, and `@Retention(RUNTIME)` is what
makes the next section possible.

Notice what is *not* here: `UserController` has no idea a router exists. It
declares intent - "this method serves `/users`" - and some future piece of
code will act on it. That separation is the point of the whole feature.

## 15.5 Reading annotations at runtime

Runtime reading goes through reflection, and it fits in one loop:

```java
import java.lang.reflect.Method;

public class Router {
    public static void main(String[] args) {
        for (Method m : UserController.class.getDeclaredMethods()) {
            Route r = m.getAnnotation(Route.class);
            if (r != null) {
                System.out.println(r.method() + " " + r.path() + " -> " + m.getName());
            }
        }
    }
}
```

```
// Output:
GET /users -> list
POST /users -> create
```

Four things to notice, because each one is a bug you will personally hit:

1. **`getAnnotation` returns `null` for two different reasons**: the method
   has no `@Route`, *or* the annotation's retention isn't `RUNTIME`. The
   compiler will happily let you ship `CLASS` retention; the router then finds
   nothing and prints nothing. If your framework suddenly "stops seeing" your
   annotations, check retention first.
2. **Values are plain getters.** `r.path()` and `r.method()` are ordinary
   method calls returning `String` - once you hold the annotation object, it's
   just an object.
3. **`getDeclaredMethods()` vs `getMethods()`:** declared means *this class
   only*, including private ones; `getMethods()` means public methods
   *including inherited ones*. Scanning for annotations with `getMethods()`
   silently picks up inherited annotations too - useful sometimes, surprising
   otherwise.
4. **Method order is not your source order.** The JVM doesn't promise to
   return `getDeclaredMethods()` in declaration order. Never build behavior on
   it; sort explicitly if order matters.

## 15.6 Annotation processors: the compile-time magic

`javac` has a second life: while compiling, it can hand your annotations to
*annotation processors* that read them and generate brand-new source files
into `target/generated-sources`. Lombok's `@Getter`, `@Setter`, `@Builder`,
and MapStruct's `@Mapper` work this way - the methods you call were never
typed by you; the processor wrote them during compilation. That's also why
deleting Lombok from the build or disabling annotation processing in your IDE
makes the project look like the language itself stopped working: half your
code was being generated on the spot. Jackson is the other pattern, and it
doesn't generate anything - `@JsonProperty` and friends are read by the
library *at runtime* to steer serialization. So: processors generate code at
compile time; runtime annotations steer behavior without generating a line.
Same syntax, two completely different mechanisms.

## 15.7 Reflection starts with `Class<?>` objects

Every reflective operation begins with a `Class<?>` object - the JVM's
handle to a loaded class. There are three ways to get one:

```java
Class<?> fromInstance = "hello".getClass();                 // ask an object
Class<?> fromType    = String.class;                        // name the type (compile-time safe)
Class<?> fromName    = Class.forName("java.lang.String");   // a string, resolved at runtime
```

All three produce the same `Class` object for `java.lang.String`, and that
shared identity is why `instanceof` and reflective checks agree. What
separates them is when they can fail:

```java
System.out.println(String.class.getSimpleName());    // String
System.out.println(String.class.getPackageName());   // java.lang
```

- `getClass()` can't fail - you're holding an object, it has a class.
- `T.class` can't fail either - if it compiles, the type exists.
- `Class.forName()` throws `ClassNotFoundException` (a checked exception, so
  the compiler forces you to deal with it - see
  [chapter 9](09-exceptions-and-error-handling.md)). It's the one that makes
  class names data: a plugin path in a config file, a driver name in a
  connection string.

From a `Class` you can walk the whole declaration: `getDeclaredFields()`,
`getDeclaredMethods()`, `getDeclaredConstructors()` (declared = everything
including private; without `Declared` you get the public-and-inherited view).
Each element is its own reflective object - `Field`, `Method`,
`Constructor` - and that's where the next section lives.

## 15.8 Fields, constructors, methods: inspecting and invoking

A complete tour on one tiny class:

```java
public class Point {
    private int x;
    private int y;

    public Point(int x, int y) { this.x = x; this.y = y; }

    public void grow(int by) { x += by; y += by; }

    @Override public String toString() { return "(" + x + "," + y + ")"; }
}
```

**Fields** - reading and writing a private field from outside:

```java
Point p = new Point(3, 4);

Field x = Point.class.getDeclaredField("x");   // "declared" - private included
x.setAccessible(true);                          // required for private members
System.out.println(x.get(p));                   // read
x.set(p, 42);                                   // write - no setter involved
// Output: 3
// Point is now (42,4) - every invariant the class had is now your problem
```

**Constructors** - creating objects you can't `new` directly:

```java
Constructor<Point> ctor = Point.class.getDeclaredConstructor(int.class, int.class);
Point q = ctor.newInstance(1, 2);
// Output: (1,2)
```

(`Class.newInstance()` also exists but is deprecated - it wraps constructor
exceptions badly. Use the `Constructor` object.)

**Methods** - calling by name:

```java
Method grow = Point.class.getDeclaredMethod("grow", int.class);
grow.invoke(p, 10);
System.out.println(p);
// Output: (52,14)
```

Arguments are boxed into `Object...`, and the return value comes back as
`Object` - generics don't survive reflection, so you cast it yourself.

**The Java 17 encapsulation rules**, which changed the game:

- `setAccessible(true)` on **your own classes** works fine - you're the
  owner.
- On **JDK internals** (`java.lang`, `java.util` private guts) it now throws
  `InaccessibleObjectException` by default. Strong encapsulation of JDK
  internals became the default in JDK 16; code that poked at
  `ArrayList.elementData` used to work and now doesn't. That's deliberate -
  `--add-opens java.base/java.util=ALL-UNNAMED` is the escape hatch, and
  needing it is a design smell, not a setup step.
- The module system is the wall behind this (more in
  [chapter 17](17-building-and-testing.md)); encapsulation is the door it
  closed.

**One exception gotcha:** if the invoked method throws, `invoke` doesn't pass
the exception through. You get an `InvocationTargetException` wrapping the
real one - unwrap with `getCause()`, or your stack trace points at the
reflection internals instead of your bug.

## 15.9 The cost, the danger, and where framework magic lives

Reflection moves checks from compile time to runtime, and that trade is never
free:

- **Typos become production incidents.** `getDeclaredMethod("serlize")`
  compiles perfectly and throws `NoSuchMethodException` only when that code
  path runs. Nothing in your build ever checked the string.
- **It's slower.** Direct calls can be inlined by the JIT; reflective calls
  fight for every optimization. Modern JVMs close the gap for light use, but
  reflection in a hot loop shows up in profiles.
- **Obfuscation and shrinking break it.** Minifiers rename classes and
  methods; string-based lookups then point at names that no longer exist.
  Android's shrinker is where a lot of people learn this lesson.
- **Generics are erased.** `List.class` knows it's a `List`, not that it was
  declared as `List<String>`. Reflection sees the raw type, always.
- **Encapsulation closes doors** (§15.8) - and modules close more.

So where does it all live in the software you use? **JUnit** scans your test
classes, reads `@Test` and `@BeforeEach` through reflection, and invokes them
from strings - that's why a test with the wrong signature silently doesn't
run ([chapter 17](17-building-and-testing.md)). **Jackson** reads fields,
getters, and `@JsonProperty` to turn objects into JSON. **Spring and Guice**
read `@Autowired`/`@Inject`, pick constructors you never called, and wire
whole object graphs - then hand you `NoSuchBeanDefinitionException` when a
name in a string doesn't match anything. When a framework fails with an error
about a class, method, or bean it "couldn't find", you are standing in this
chapter.

The honest rule: **use annotations to declare intent, use reflection to act on
declarations when you're the framework - and never put business logic in
either.** A `@Route` annotation is a statement; the router that reads it is a
framework; the code that decides what a user *is* belongs in ordinary,
compiled, type-checked Java.

## Where this shows up in real projects

1. **Test runners.** Every `@Test` method you've ever written was discovered
   and invoked reflectively. Understand this and JUnit's oddities (wrong
   signature = test never runs) stop being weird.
2. **Serialization.** Jackson, Gson, and Java's own `Serializable` all lean
   on reflection to reach private fields - which is why renaming a field
   silently changes your JSON contract.
3. **Dependency injection.** Spring, Guice, Dagger: annotations declare, a
   container reflects, objects appear. Dagger blurs the line by generating
   the reflection out of existence at compile time.
4. **Web frameworks.** `@RequestMapping`, `@Route`, `@GET` - the router from
   §15.4 is a miniature of what Spring MVC and Javalin actually do.
5. **Your own tooling.** Anything that walks a codebase - linters, coverage
   tools, ORMs - is a reflection client. Write one once and every framework
   you use afterwards makes sense.
6. **Plugin systems.** `Class.forName(driverName)` is why JDBC works by
   string: the class is loaded on demand, then instantiated reflectively.

When to reach for which:

| Reach for | Because | Example |
| --- | --- | --- |
| An annotation | you're declaring intent for someone else to act on | `@Test`, `@Route`, `@Deprecated` |
| Reflection | you're the someone else - a framework, serializer, test runner, tool | the router in §15.5 |
| Neither | the logic belongs in ordinary compiled code | business rules, calculations |

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `getAnnotation()` returns `null` for an annotation that's right there in the source | Retention is `SOURCE` or (by default) `CLASS` - not `RUNTIME` | Add `@Retention(RetentionPolicy.RUNTIME)` and rebuild |
| "annotation not applicable to this kind of declaration" | Your `@Target` excludes the element you're annotating | Add the `ElementType`, or drop `@Target` if any placement is legal |
| `NoSuchMethodException` / `ClassNotFoundException` only in production | The name lives in a string nobody's compiler checked - or an obfuscator renamed the class | Keep reflective names in one constant, and add a test that touches every reflective lookup |
| `InaccessibleObjectException` on `java.*` internals | JDK 16+ strong encapsulation blocks `setAccessible` into the JDK | Use the public API instead; `--add-opens` is a last resort, not a config file habit |
| Stack trace points at `java.lang.reflect.Method.invoke` instead of your code | The real exception is wrapped in `InvocationTargetException` | Unwrap: `catch (InvocationTargetException e) { throw e.getCause(); }` |
| `@SuppressWarnings("unchecked")` seems to do nothing | The string is a typo - it's stringly typed and never validated | Copy the exact warning text from the compiler output |
| Lombok's generated methods "don't exist" in the IDE | Annotation processing is off, or the IDE cache is stale | Enable annotation processing in settings, then rebuild |
| Setting a private field via reflection corrupts state later | You bypassed the constructor and every invariant the class maintains | Reflection for reading and tooling; let constructors and setters own writes |

## Practice

1. Take an override from any earlier chapter, delete `@Override`, then mistype
   the method name by one letter and compile. **Observe:** it compiles - the
   method is now a new method nothing calls. Add `@Override` back, repeat, and
   observe the compile error catching you instead.
2. Build `@Route`, `UserController`, and `Router` from §15.4-15.5 verbatim.
   **Observe:** two lines of output mapping `GET`/`POST` routes to method
   names.
3. Delete the `@Retention(RUNTIME)` line from `@Route`, recompile, rerun.
   **Observe:** zero output - the annotation is still in your source and still
   compiles, but the runtime sees nothing. This single experiment explains
   half of all "my framework ignores my annotation" bug reports.
4. Add `@Target(ElementType.FIELD)` only, then try `@Route(path = "/x")` on a
   method. **Observe:** a compile error naming the target - and after adding
   `ElementType.METHOD` back, it compiles again.
5. Reflect into a private field of your own class, then try the same trick on
   `java.util.ArrayList`'s internals on Java 17. **Observe:** your class works,
   the JDK class throws `InaccessibleObjectException` - the encapsulation
   line, drawn by running into it.
6. Write `void boom() { throw new IllegalStateException("real cause"); }`,
   call it via `Method.invoke`, catch the exception, and print
   `e.getCause()`. **Observe:** the trace names your exception, once you
   unwrap it.
7. Annotate one method `@Deprecated(since = "1.0", forRemoval = true)` and
   call it from `main`. **Observe:** `javac` prints a warning at the call
   site - the annotation doing its job at compile time.

## Questions

1. What is an annotation, in one sentence, and what does it *not* do?
2. Why does deleting `@Override` and mistyping a method name compile
   successfully, while keeping it fails?
3. What do `SOURCE`, `CLASS`, and `RUNTIME` retention each mean, and which is
   the default?
4. Your `@Route` compiles and appears in the source, but `getAnnotation()`
   returns `null` at runtime. What is the first thing to check?
5. What is the difference between `getDeclaredMethods()` and `getMethods()`?
6. Name three ways to obtain a `Class<?>` object, and one way they differ.
7. You call `setAccessible(true)` on a private field of `java.lang.String`
   under Java 17. Why doesn't the compiler stop you, and what happens at
   runtime?
8. When the method you called via `Method.invoke` throws, what exception do
   you catch, and how do you get to the real one?

## Answers

1. **A declaration of metadata about a program element, read by the
   compiler, the JVM, or a tool.** It changes what *readers of your code* know
   or check; it never changes the behavior of the annotated code itself.

   ```java
   @Override public String toString() { return "hi"; }
   // Output: identical behavior with or without the annotation -
   // but only the annotated version fails to compile if the signature drifts
   ```

2. **`@Override` asks the compiler to verify the signature against the
   parent class.** Delete it and `arrea()` is a fresh method - no override,
   no error, silent bug. Keep it and the typo becomes
   "method does not override or implement a method from a supertype" at
   compile time.

   ```java
   class Square extends Shape {
       @Override public double arrea() { return 1; }   // Output: compile error
   }
   ```

3. **`SOURCE` is discarded after compilation, `CLASS` is written into the
   `.class` file but invisible to reflection, `RUNTIME` is in the `.class`
   file and readable via reflection.** The default is `CLASS` - which is why
   forgetting retention produces annotations that compile but vanish at
   runtime.

   ```java
   @Retention(RetentionPolicy.RUNTIME) @interface Marker {}
   @interface Gone {}                        // default: CLASS
   // Output: Marker visible to getAnnotation(), Gone silently returns null
   ```

4. **The retention.** If `@Route` lacks `@Retention(RUNTIME)`, it defaults
   to `CLASS` and is invisible to reflection. Second check: is the annotation
   actually on the element you're scanning (`getDeclaredMethods` vs
   `getMethods`)?

   ```java
   Route r = UserController.class.getDeclaredMethods()[0].getAnnotation(Route.class);
   System.out.println(r);   // Output: null when retention isn't RUNTIME
   ```

5. **`getDeclaredMethods()` returns everything declared in this class,
   including private methods; `getMethods()` returns only public methods,
   including inherited ones.** Scanning for annotations: declared = your class
   only, `getMethods()` = your class plus everything it inherits from
   `Object` and parents.

   ```java
   System.out.println(UserController.class.getMethods().length);
   // Output: more than declared - inherited Object methods are included
   ```

6. **`instance.getClass()`, `SomeType.class`, and
   `Class.forName("fully.qualified.Name")`.** They differ in failure modes:
   the first two can't fail at runtime, `Class.forName` throws the checked
   `ClassNotFoundException` - which is exactly what makes class names usable
   as data.

   ```java
   System.out.println("a".getClass() == String.class);   // Output: true
   ```

7. **It's not a compile error - the string "java.lang.String" only exists at
   runtime.** On Java 17 you get `InaccessibleObjectException` (unless the
   package is opened with `--add-opens`), because JDK internals are strongly
   encapsulated by default since JDK 16.

   ```java
   Field f = String.class.getDeclaredField("value");
   f.setAccessible(true);   // Output: InaccessibleObjectException on Java 17
   ```

8. **You catch `InvocationTargetException`**, which wraps whatever your
   method threw. Unwrap it with `getCause()` (or rethrow the cause) - the
   wrapper's stack trace leads to `java.lang.reflect`, not your bug.

   ```java
   try { m.invoke(obj); }
   catch (InvocationTargetException e) { System.out.println(e.getCause()); }
   // Output: java.lang.IllegalStateException: real cause
   ```

## What you know now

- What an annotation is: compile-time-consumed metadata, declared with
  `@interface`, members as constants, extending `Annotation` implicitly.
- The five built-ins you'll actually use, and what each one checks or
  promises.
- `@Target` and `@Retention` - and the `CLASS`-by-default trap that makes
  annotations vanish at runtime.
- Writing your own annotation (`@Route`) and reading it back with
  `getAnnotation`, including why method order and `getDeclaredMethods` vs
  `getMethods` matter.
- Annotation processors as the compile-time half (Lombok generates) versus
  runtime annotations as the steering half (Jackson reads).
- Reflection from `Class<?>` objects down to `setAccessible`, constructors,
  and `invoke` - plus the Java 17 encapsulation line you can no longer cross.
- The honest cost ledger: strings instead of compiler checks, obfuscation,
  erasure, wrapping exceptions - and the rule that keeps you out of trouble.

Next: [JVM memory and performance](16-jvm-memory-and-performance.md) - stack
vs heap, what the garbage collector actually does, and the measurements that
come before every optimization.
