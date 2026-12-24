---
layout: default
title: JVM memory and performance
parent: Java
nav_order: 16
---

# JVM memory and performance

Everything you write in Java runs inside a machine with two memory stories
running at once: a per-thread stack of method frames that lives and dies with
the call, and a shared heap where objects are born and - eventually - get
collected. Most "my app is slow" and "my app died" incidents come down to one
of those two stories being misunderstood, so we start there: what happens on
`new`, what a method call actually costs, and why recursion has a ceiling.

Then the heap in more detail - generational collection in plain words, what
"unreachable" really means, and why `System.gc()` is a request the JVM is
free to ignore. After that, the diagnosis half: `OutOfMemoryError`, the `-Xmx`
knob, and how to watch GC pauses instead of guessing at them. We close with
the performance chapter's one hard rule - measure before you optimize,
because the JIT will happily delete your benchmark while you're not looking.

Read this with chapter 9's error handling nearby: most of what follows
explains the errors you've already seen thrown.

## 16.1 The JVM at 10,000 feet

Your program doesn't run. `javac` turns source into bytecode, and a whole
machine reads that bytecode and figures out how to execute it:

```
Hello.java ── javac ──▶ Hello.class (bytecode, portable, .class file)
                             │
                             ▼  at runtime
   ┌────────────────────── the JVM ──────────────────────┐
   │ 1. classloader     loads .class files on demand    │
   │ 2. bytecode verify rejects code that can't run     │
   │ 3. execution                                            │
   │      interpreter  ── runs cold code immediately     │
   │      JIT compiler ── compiles hot code to native    │
   │ 4. runtime data areas                                │
   │      stack (per thread)  +  heap (shared)           │
   │ 5. GC             reclaims unreachable heap objects │
   └─────────────────────────────────────────────────────┘
```

Why each stage exists:

- **Classloading** is lazy - a class is loaded the first time it's actually
  needed, which is why a typo in a class name you never touch doesn't crash
  the program until something touches it.
- **The verifier** runs before any bytecode executes and rejects code that
  would break the language's guarantees (illegal casts, forged access). This
  is the "write once, run anywhere" promise's enforcement arm: the JVM never
  trusts your `.class` file just because `javac` produced it.
- **Interpreter then JIT.** New code starts interpreted (fast start, slow
  loop). Methods called thousands of times get compiled to native machine
  code - and the compiler *profile-guided*: it assumes, for example, that a
  virtual call almost always hits the same class, and deoptimizes if that
  assumption breaks. This is why Java performance has a warmup phase.
- **Runtime data areas** are §16.2's stack and heap - the memory model you
  actually reason about.
- **GC** is §16.6.

## 16.2 Stack vs heap

Every thread gets its own stack; all threads share one heap:

```
  thread "main"              thread "worker"                 shared heap
┌───────────────────┐     ┌───────────────────┐     ┌─────────────────────────┐
│ frame: process()  │     │ frame: run()      │     │  ┌───────┐ ┌──────────┐ │
│  int count = 3    │     │  int id = 7       │     │  │"hello"│ │ Order(…) │ │
│  String s ────────┼──┐  │  byte[] buf ──────┼──┐  │  └───────┘ └──────────┘ │
├───────────────────┤  │  ├───────────────────┤  │  │  ┌──────────┐          │
│ frame: handle()   │  │  │ frame: retry()    │  │  │  │ List(…)  │          │
│  Order o ─────────┼──┼──┼───────────────────┼──┼─▶│  └──────────┘          │
│  (reference only) │  │  │                   │  │  │  objects live here     │
└───────────────────┘  │  └───────────────────┘  │  └─────────────────────────┘
        stack           │          stack          │              ▲
                        └───────────┼─────────────┘              │
                                    └──── references point ──────┘
```

The rules, and why they matter:

- **The stack holds frames, one per method call.** Each frame contains the
  method's local variables, parameters, and - for object types - the
  *reference*, not the object.
- **The stack dies with the thread** and unwinds in LIFO order. When a method
  returns, its frame is gone. That's why locals don't need to be cleaned up.
- **The heap holds the objects themselves**, shared by every thread, and
  lives until garbage collection says otherwise.
- **Primitives and references live wherever their owner lives.** `int x = 3`
  inside a method is on the stack; the `new Point(3,4)` it points to is on
  the heap.
- **Stack frames are cheap** (a few dozen bytes) and their size is known at
  compile time; heap allocation is an arena bump-pointer most of the time -
  fast, but the reclamation story is the whole of §16.6.

Two consequences you'll feel directly: passing an object to a method passes a
*reference* (mutations are visible to the caller), and returning a local
primitive copies the value while returning a local object copies only the
pointer.

## 16.3 What exactly happens on `new`

Four things happen, in order, and each one is observable:

```java
Point p = new Point(3, 4);
```

1. **Allocate on the heap.** The JVM finds room for a `Point` (header +
   two `int` fields) - usually by bumping a pointer in the young generation.
   The memory arrives zeroed; nothing is initialized yet.
2. **Run the constructor.** `Point(3, 4)` executes, writing `x` and `y`.
   Constructor chaining (`this(...)`) happens here too.
3. **Store the reference.** The heap address lands in the local variable `p`
   - on the stack, in `main`'s frame.
4. **Hand back control.** If any step throws (constructor failure), the
   object is abandoned on the heap with *no reference ever stored* - it's
   garbage before it was ever usable.

```java
Point p = new Point(3, 4);
System.out.println(p);        // (3,4)
p = new Point(9, 9);          // first Point still exists... until GC notices
System.out.println(p);        // Output: (9,9) — the first object is now unreachable
```

The gotcha worth naming: **the reference is not the object.** Two variables
can hold the same reference (`Point q = p;`), so "assigning" an object
variable copies a pointer. That's why `==` compares references and `.equals()`
compares content - the question chapter 5 keeps asking, now with a memory
explanation behind it.

## 16.4 Method frames, recursion, and StackOverflowError

Each method call pushes a frame; each return pops it:

```
 depth   call                 frame holds
   3     sum(list, 2)         index=2, total=...
   2     sum(list, 1)         index=1, total=...        ▲ newest frame
   1     sum(list, 0)         index=0, total=...        │ on top
   0     main()               everything in main        ▼
```

Frames are finite: the stack has a size (commonly 512KB-1MB, set with
`-Xss`). Deep recursion pushes frames faster than returns pop them, and when
the stack fills you get:

```java
static int count(int n) { return n == 0 ? 0 : count(n - 1); }

public static void main(String[] args) {
    System.out.println(count(10_000));      // fine
    System.out.println(count(1_000_000));   // boom
}
// Output: Exception in thread "main" java.lang.StackOverflowError
```

`StackOverflowError` is an `Error`, not an `Exception` - it means the
platform ran out of a resource, not that your logic hit a problem. You don't
"handle" it in business code; you fix the unbounded recursion (or the
missing base case). It's the sibling of `OutOfMemoryError` from §16.8: both
are resource exhaustion, on different resources. [Chapter 9](09-exceptions-and-error-handling.md)
draws the line between exceptions you handle and errors you respond to.

Two practical notes: the depth limit depends on frame size (a method with
many locals dies sooner), and an *iterative* rewrite with a loop uses one
frame no matter how many items - which is why tail recursion in Java is
"just" a loop, since the JVM doesn't optimize it away.

## 16.5 The heap's neighborhoods, and the String pool

The heap is divided by *generation*, based on one observation: most objects
die young.

```
                       heap
 ┌───────────────────────────────────────────────────────┐
 │ young generation                                     │
 │  eden          survivor space A     survivor space B  │
 │  [new objects] [survived 1st GC]    [survived 2nd]    │
 │  most objects die here, reclaimed in milliseconds     │
 ├───────────────────────────────────────────────────────┤
 │ old generation                                        │
 │  [long-lived objects promoted from young]             │
 │  collected rarely, each collection costs more         │
 ├───────────────────────────────────────────────────────┤
 │ metaspace: class metadata (not your objects)          │
 └───────────────────────────────────────────────────────┘
```

A new object starts in eden. It survives a garbage collection? It moves to a
survivor space, and again. Survive long enough and it's *promoted* to the old
generation. That's the entire generational trick: young collections are cheap
because most of what they look at is already dead, so they happen often;
old-gen collections are expensive, so they happen rarely.

**The String pool**, recapped from [chapter 5](05-arrays-and-strings.md): the
JVM keeps one copy of interned strings, so `String a = "hi"` and
`String b = "hi"` can share one object on the heap (behind two separate
references). String literals are pooled automatically; `new String("hi")`
always makes a fresh object, which is why comparing pooled strings with `==`
happens to work and comparing constructed ones doesn't. The pool lives in the
heap - interned strings are still objects that GC can reclaim if nothing
references them.

## 16.6 Garbage collection, honestly

**"Unreachable" is the technical term, and it's precise.** An object is
garbage when no chain of references from any *root* - a live thread's stack,
static fields, JNI handles - can reach it. Not "when you're done with it", not
"when it goes out of scope" (scope ends; the object may not). If your code
still holds a reference in a field or a collection, the object is reachable
and GC won't touch it, no matter how finished you are with it.

```java
static List<byte[]> cache = new ArrayList<>();

void remember(byte[] big) { cache.add(big); }   // every call makes big reachable forever

// Output: cache grows, heap grows, young gen fills faster — and none of it is collectable
```

**When does GC run?** When allocation pressure says so - roughly, when eden
fills up. There's no schedule and no `gc()` method you can call that
guarantees anything:

- `System.gc()` is a **suggestion**. The JVM may run a full collection, a
  minor one, or ignore you entirely (it can be disabled with
  `-XX:+DisableExplicitGC`). Calling it in production code is almost always a
  mistake; the correct response to "we need memory back" is to stop retaining
  memory you don't need.
- **Stop-the-world pauses** are real: some collection phases halt every
  thread to move objects and fix references. Modern collectors keep these
  pauses short (sub-millisecond to a few milliseconds for young collections),
  but a long pause is the classic "our p99 latency spiked" cause - the work
  didn't get slower, the threads were waiting for GC.
- **Generational collection in plain words:** most of the time the JVM
  evacuates eden, copies the few survivors out, and reclaims the rest -
  cheap, because dead-at-birth objects were never touched. Only when old-gen
  pressure builds does the more thorough (and slower) collection run.

## 16.7 Java "memory leaks" are retention bugs

Java has no `free()` and no dangling pointers, so its leaks are always the
same shape: **you still hold a reference to something you'll never use
again.** The object is perfectly alive - it's your reachability that's wrong.

The three classics:

```java
// 1. a static collection that only grows
static final List<Request> LOG = new ArrayList<>();
void log(Request r) { LOG.add(r); }        // lives as long as the JVM

// 2. a listener that was never removed
button.addActionListener(handler);          // component discarded...
// ...but the button still references handler (or vice versa)

// 3. ThreadLocal with a thread that outlives the value
static final ThreadLocal<DateFormat> FMT =
        ThreadLocal.withInitial(DateFormat::getDateInstance);
// in a pooled thread: the value sticks to the thread, the key (your class)
// can't be unloaded — classic ThreadLocal leak in app servers
```

Each one keeps objects reachable from a root (static field, live component,
long-lived pooled thread), so GC never collects them, and the heap ratchets
upwards one session at a time. The ThreadLocal case is the subtlest and it's
covered properly in [chapter 13](13-concurrency.md): the fix is `remove()`
when you're done with the value.

The diagnostic question is always the same: **what still points at this?**
Heap dump, find the object, look at its *incoming* references - the chain
back to a root is your leak.

## 16.8 Diagnosing: OutOfMemoryError, heap sizing, and watching GC

When the heap can't grow enough (or is capped), you get:

```text
java.lang.OutOfMemoryError: Java heap space
```

The knobs are two JVM flags, set before the class name:

```bash
java -Xms512m -Xmx2g -jar app.jar
#   │         │
#   │         └─ maximum heap (the ceiling)
#   └─ initial heap (the floor; grows up to -Xmx as needed)
```

Guidance that saves a week of flailing: **give `-Xmx` what your workload
actually needs and no more** - bigger heaps mean longer full collections, not
less pressure. The default is often a quarter of machine RAM, which can be
too much on a shared box and too little for a batch job. Other useful forms
of the same error: `Metaspace full` (too many classes loaded) and
`GC overhead limit exceeded` (the JVM spent ~98% of time collecting and
gained 2% - your app is drowning).

Seeing GC instead of guessing:

```bash
java -Xlog:gc*:file=gc.log -jar app.jar      # every GC event, with timestamps
jstat -gc <pid> 1000                         # live GC counters, refreshed per second
```

```text
// Output: [GC (Allocation Failure) 2048000K->123456K(4096000K), 0.0123456 secs]
//         young collection: 2 GB down to 120 MB in 12 ms — pause = 0.0123456 secs
```

One-line mentions for the heavier tools: **VisualVM** gives you a live heap
graph and sampler in a GUI; **JFR (Java Flight Recorder)** records CPU,
allocation, and GC events with near-zero overhead, on in production when you
need a flight recorder for the incident after the incident. All three exist
because the only trustworthy facts about memory are measured ones.

## 16.9 Measure first: the honest performance section

Before optimizing anything, internalize the three traps that make honest
people ship slower code:

1. **Profile first.** "This loop feels slow" is a hypothesis. A profiler
   (VisualVM sampler, JFR, async-profiler) tells you where time or
   allocations actually go. The hotspot is almost never where you guessed -
   it's usually one allocation inside a helper called ten million times.
2. **JIT warmup.** Code runs interpreted until it's hot, then gets compiled.
   A method's first thousand calls tell you nothing about its steady-state
   speed. Benchmarks must warm up before they measure - and microbenchmarks
   written by hand lie spectacularly.
3. **Dead-code elimination.** The JIT deletes computations whose results are
   never used - including, in a naive benchmark, your entire loop:

```java
long start = System.nanoTime();
int sum = 0;
for (int i = 0; i < 10_000_000; i++) sum += i;   // result never printed
System.out.println(System.nanoTime() - start);   // measures ~nothing
// Output: the loop was legal to delete — timing an empty program
```

Use JMH (the Java Microbenchmark Harness) for anything you intend to publish,
and treat hand-rolled `nanoTime` loops as demos, not evidence. And past the
traps: **don't micro-optimize.** Replacing `StringBuilder` concatenation in a
method called twice a day is noise; moving from "load 10M rows into a List" to
a streaming pipeline is a design fix that no flag will ever match.

One memory-adjacent language rule from [chapter 11](11-lambdas-and-streams.md):
lambdas capture local variables, and those variables must be **effectively
final** - not because Java is precious, but because the captured value is
copied into an object that may outlive the frame where the variable lived.
Reassigning it would make the copy a lie.

The checklist, in the only order that works:

```
1. measure        profile + JFR/VisualVM, find the real hotspot
2. find allocs    who is creating the objects GC keeps chewing on?
3. fix design     reuse, stream instead of loading everything, stop retaining
4. only then      tune -Xmx, collector flags, -Xss — the last step, not the first
```

## Where this shows up in real projects

1. **A latency spike that isn't in your code.** p99 jumps from 20ms to 400ms
   once an hour - that's a full GC pause, and `-Xlog:gc*` proves or disproves
   it in five minutes.
2. **"OutOfMemoryError" tickets.** Usually a cache without eviction, a
   collection read into memory that should stream, or `-Xmx` left at the
   default on a bigger dataset. The heap size is the last thing to change.
3. **App-server sessions that never shrink.** Static `Map<String, User>` as a
   cache: the heap grows monotonically until restart - §16.7's retention
   bug, wearing a business-logic costume.
4. **Deep recursion over user-supplied input.** A parser that recurses per
   nesting level can be driven to `StackOverflowError` from the outside -
   input validation is the fix, not a bigger `-Xss`.
5. **Batch jobs that stream vs load.** Reading 50M rows into a `List` then
   processing is the design mistake no GC flag fixes; an iterator or stream
   keeps memory flat.
6. **Benchmark-driven "optimizations".** A PR that makes code uglier for a
   2% win measured in a warmup-skewed loop - the change to reject in review.
7. **Pooled threads retaining request state.** ThreadLocal leftovers from
   [chapter 13](13-concurrency.md) are the leak that only appears in
   production, hours after the first request.
8. **Sizing a service.** Knowing heap, stack, and metaspace exist (and what
   each holds) is the difference between `-Xmx` chosen from measurement and
   `-Xmx` chosen from superstition.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| Heap usage ratchets up until restart, never comes down | Something reachable is retaining what you're finished with - static collections, listeners, ThreadLocals | Find the incoming reference chain (heap dump); evict, remove, or `ThreadLocal.remove()` |
| p99 latency spikes with no code change | Stop-the-world GC pauses - threads are waiting, not working | Log GC (`-Xlog:gc*`), then fix allocation rate or tune the heap - measure first |
| `System.gc()` doesn't free anything | It's a suggestion, and reachable objects aren't collectable regardless | Stop retaining the memory; don't rely on explicit GC (it can be disabled) |
| `StackOverflowError` on deep input | Unbounded recursion - each call pushes a frame | Rewrite iteratively, or bound/validate the input depth |
| `OutOfMemoryError` after raising `-Xmx` | The heap was the symptom; a growing retained set is the cause | Profile first, fix the retention; flags come last |
| Benchmark says my code got 50× faster | JIT dead-code elimination removed the loop, or it never warmed up | Use JMH; warm up; consume the result |
| Objects are "out of scope" but still in the heap | Scope ends the variable, not the object - another reference still points at it | Ask "what still points at this?" - that chain is the leak |
| A lambda won't compile: "local variables referenced from a lambda must be final" | Captured locals must be effectively final - the copy outlives the frame | Copy to a new `final` variable inside the lambda body |
| Full GCs take seconds after raising the heap | Bigger old generation = longer collections | Size the heap from measurement, not from "more is better" |

## Practice

1. Run any earlier chapter's program with `java -Xlog:gc*` and read the log.
   **Observe:** at least one GC event with a pause duration in seconds field -
   real numbers instead of folklore.
2. Write the recursion from §16.4 and lower the depth until it throws, then
   raise it. **Observe:** `StackOverflowError` appears at a repeatable depth
   for a given stack size; `-Xss1m` moves it.
3. Build the retention bug from §16.6: add objects to a static list in a
   loop, log the list size and `Runtime.getRuntime().totalMemory() - freeMemory()`.
   **Observe:** used memory climbs and never returns - a leak you made on
   purpose.
4. Fix your own leak from task 3 (clear the list), rerun, and force pressure
   with a loop allocating byte arrays. **Observe:** memory climbs, then drops
   back after a young collection - collectable garbage behaving correctly.
5. Hit the naive benchmark from §16.9: time a loop whose result you don't
   print, then time the same loop printing the result. **Observe:** the
   no-output version is absurdly "faster" - dead-code elimination, live.
6. Run a program with `-Xmx32m`, allocate `byte[10_000_000]` (~10MB, but keep
   the references). **Observe:** `OutOfMemoryError: Java heap space`; then add
   the references to a list and watch the error arrive sooner.
7. Start any short program with `-Xlog:gc*:file=gc.log` and open the log.
   **Observe:** each line shows heap before → after and the pause time -
   the whole GC story in ten lines.

## Questions

1. What's on the stack, what's on the heap, and which of the two is shared
   between threads?
2. In order, what happens when `Point p = new Point(3, 4);` executes?
3. Why does deep recursion throw `StackOverflowError`, and what kind of
   failure is it (Exception or Error)?
4. Define "unreachable" precisely. Why doesn't going out of scope free an
   object?
5. What is `System.gc()` guaranteed to do, and what actually triggers
   collection?
6. Why do young-generation collections happen often while old-generation
   collections happen rarely?
7. Name two classic Java "leak" shapes and the root reference that keeps each
   one alive.
8. What are dead-code elimination and JIT warmup, and how do they corrupt a
   hand-written benchmark?

## Answers

1. **The stack holds per-thread method frames** - locals, parameters, and
   references - and belongs to one thread. **The heap holds the objects
   themselves** and is shared by all threads. That's why passing an object
   between threads shares state, but passing a primitive doesn't.

   ```java
   // Output: main's stack frame has the reference; every thread's objects
   // sit in the same heap, guarded by the concurrency rules of chapter 13
   ```

2. **Allocation, construction, reference storage:** (1) the JVM allocates
   zeroed heap space for `Point`; (2) the constructor runs and writes `x`
   and `y`; (3) the resulting reference is stored in local `p` on the stack.
   If the constructor throws, step 3 never happens and the object is
   unreachable garbage from the start.

   ```java
   Point p = new Point(3, 4);
   System.out.println(p);   // Output: (3,4)
   ```

3. **Each call pushes a frame; the stack is finite** (default roughly
   512KB-1MB). Infinite or very deep recursion fills it and the JVM throws
   `StackOverflowError`. It's an `Error`, not an `Exception` - resource
   exhaustion, not a condition your business code catches.

   ```java
   static int f(int n) { return n == 0 ? 0 : f(n - 1); }
   f(1_000_000);   // Output: java.lang.StackOverflowError
   ```

4. **An object is unreachable when no chain of references from any root -
   live thread stacks, static fields, native handles - can reach it.** Going
   out of scope only destroys the *variable*; the object survives if another
   reference still points at it (a field, a collection, a static).

   ```java
   static List<Object> keep = new ArrayList<>();
   void f() { Object o = new Object(); keep.add(o); }
   // Output: o goes out of scope, o's object stays reachable via keep
   ```

5. **Nothing - it's a request the JVM may ignore** (it can be disabled
   entirely with `-XX:+DisableExplicitGC`). Collection actually runs when
   allocation pressure demands it: eden fills, a young collection fires.

   ```java
   System.gc();   // Output: may do nothing at all; reachable objects stay
   ```

6. **Most objects die young, so young collections reclaim a lot of garbage
   for little work** - eden is cheap to evacuate. Survivors get promoted to
   the old generation, which is scanned far less often because collecting it
   is expensive; it only runs when old-gen pressure or policy demands it.

   ```text
   // Output: eden fills in seconds → minor GC (ms);
   //         old gen fills over hours → major GC (tens-hundreds of ms)
   ```

7. **A static collection that only grows** (kept alive by the class's static
   field, which lives as long as the JVM) and **a listener or ThreadLocal
   never removed** (kept alive by a live component or a long-lived pooled
   thread). Both are retention bugs: GC can't help because something reachable
   still points in.

   ```java
   static final List<byte[]> LOG = new ArrayList<>();
   // Output: every byte[] added is reachable forever — until the JVM exits
   ```

8. **Dead-code elimination** is the JIT deleting computations whose results
   are unused - so a benchmark whose result is never consumed times an
   empty program. **Warmup** is the period where code runs interpreted before
   being compiled - so early timings measure the slow path, not steady state.
   Both are reasons hand-written benchmarks lie: use JMH, warm up, consume
   the result.

   ```java
   int sum = 0;
   for (int i = 0; i < 10_000_000; i++) sum += i;   // never used
   System.nanoTime();   // Output: measures nothing — the loop was deletable
   ```

## What you know now

- The JVM pipeline: classload → verify → interpret/JIT → runtime data areas →
  GC, and why each stage exists.
- Stack vs heap: frames per thread, objects shared, references pointing
  across - and the four steps of `new`.
- Why recursion has a ceiling, what `StackOverflowError` means, and when an
  `Error` is the right thing to respond to rather than catch.
- The generational heap, the String pool's place inside it, and "unreachable"
  as a precise, roots-based definition.
- GC as allocation-pressure-driven with real stop-the-world pauses -
  `System.gc()` as a suggestion, not a command.
- Java's leak shape: retention, not missing `free()` - static collections,
  unremoved listeners, ThreadLocal keys - and the "what still points at this?"
   diagnostic question.
- Diagnosis and tuning: `OutOfMemoryError`, `-Xms`/`-Xmx`, `-Xlog:gc*`,
  `jstat`/VisualVM/JFR - and the order: measure → find allocations → fix
  design → only then tune.

Next: [Building and testing](17-building-and-testing.md) - classpath, `javac`,
Maven, Gradle, and JUnit: how one file becomes a project that survives other
people.
