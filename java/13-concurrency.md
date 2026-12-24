---
layout: default
title: Concurrency
parent: Java
nav_order: 13
---

# Concurrency

Your program sits idle waiting for a database, a file, a user click. On a
machine with eight cores, that idle time is wasted silicon; concurrency is the
answer - do other work while one part of the program waits. Java has had
threads since day one - longer than most frameworks you use - and the
vocabulary learned here (locks, visibility, atomics) transfers to every other
language that has threads.

This chapter builds the model in order: why threads exist, how to start one,
the states a thread moves through, and what goes wrong when two threads touch
the same variable. You will watch a race condition print a wrong number on
your own machine before you learn the four tools that fix it: `synchronized`,
`volatile`, atomic classes, and `Lock`. Then deadlock, executors, safe
collections, and virtual threads - the thread-safety story has one root
problem, and the checklist at the end names it.

## 13.1 Why concurrency exists - threads vs processes

A **process** is a program running: its own address space, its own memory, its
own file handles. The OS runs processes on cores and switches between them.
Processes are isolated - crashing one does not take the others down - and that
isolation is expensive to cross (pipes, sockets, shared files).

A **thread** is a line of execution *inside* a process. Threads of one process
share the heap, the static fields, and the open files, but each has its own
stack: its own method calls, its own local variables. Sharing is free, which is
why threads are cheap - and it is exactly why this chapter exists, because
sharing is also the hazard.

```
 process: one JVM                       threads inside it
┌────────────────────────────┐        ┌────────────────────────────┐
│ heap: shared by ALL threads│        │ main    → own stack        │
│  ├── counter = 0  ◀────────┼────────┼── reads and writes it too  │
│  ├── orders = [...]        │        │ worker1 → own stack        │
│  └── config = ...          │        │ worker2 → own stack        │
│ static fields: shared      │        │ (caches, locals: private)  │
└────────────────────────────┘        └────────────────────────────┘
```

The economics in plain words: threads share memory for free but need
coordination; processes coordinate nothing but pay to share. Inside one program
threads are the tool - when you want a separate crash domain instead, that is
what a separate process is for.

## 13.2 Creating threads: subclass `Thread` or implement `Runnable`

Two ways to make a thread exist, and one of them you should always pick:

```java
public class CreateThreads {
    public static void main(String[] args) throws InterruptedException {
        // 1. the old way: subclass Thread - avoid for new code
        Thread t1 = new Thread() {
            @Override
            public void run() {
                System.out.println("from subclass: " + Thread.currentThread().getName());
            }
        };

        // 2. the right way: a Runnable - behavior as data
        Runnable task = () ->
                System.out.println("from runnable: " + Thread.currentThread().getName());

        Thread t2 = new Thread(task, "worker-2");
        t1.start();          // start() - NOT run(): run() would execute on THIS thread
        t2.start();
        t1.join();           // wait for it to finish before main exits
        t2.join();
    }
}
// Output: from subclass: Thread-0
//         from runnable: worker-2
```

Why `Runnable` wins, three reasons:

- **Separation of the job from the worker.** A `Runnable` is just a piece of
  behavior - it can be handed to an executor (§13.7), a thread pool, or a test
  harness. Subclassing `Thread` bakes the job into the class that represents
  the OS thread.
- **You only get one inheritance slot.** A class that already `extends`
  something cannot also extend `Thread`. `Runnable` composes with anything.
- **`start()` vs `run()` is a trap you avoid entirely.** Calling `t.run()`
  directly runs the code on *your* thread, synchronously - the thread never
  starts. `t.start()` is the one that creates the OS thread. Everyone trips on
  this once; with executors you stop calling either.

The `main` method runs on a thread too (`main`), and everything after it is
ordinary method calls - which is why `join()` matters: a JVM exits when all
non-daemon threads have finished, and `join()` is how `main` waits for its
workers instead of racing them to the exit.

## 13.3 Thread lifecycle: the six states

A thread is always in exactly one state, and the JVM tells you which via
`Thread.getState()`. The transitions are what to memorize:

```
                    start()
   NEW ──────────────────────▶ RUNNABLE ◀──────────────────────┐
                          │        │  │                        │
                          │        │  │ lock held by           │
                          │        │  │ someone else           │  notify() /
                          │        │  ▼                        │  wait timeout /
                          │        │  BLOCKED                  │  sleep over /
                          │        │      │                    │  join() done
                          │        │      │ acquires lock      │
                          │        │      └────────────────────┤
                          │        │                           │
                          │        │ wait() / Object.wait      │
                          │        ▼                           │
                          │      WAITING ──────────────────────┤
                          │        │                           │
                          │        │ sleep(ms) / wait(ms)      │
                          │        ▼                           │
                          │   TIMED_WAITING ───────────────────┘
                          │
                          │ run() returns (or uncaught exception)
                          ▼
                      TERMINATED
```

- **NEW** - `Thread` object built, `start()` not called yet. A `NEW` thread
  does nothing; you can call `start()` on it exactly once (a second call
  throws `IllegalThreadStateException`).
- **RUNNABLE** - eligible to run; may or may not actually be on a core right
  now. Java doesn't distinguish "ready" from "running" - both are `RUNNABLE`.
- **BLOCKED** - waiting to enter a `synchronized` block or method whose lock
  another thread holds. This is lock contention, visible in profilers.
- **WAITING** - parked with no timeout: `join()` with no argument,
  `Object.wait()`, `LockSupport.park()`. Stays until another thread wakes it.
- **TIMED_WAITING** - the same parking with a clock: `Thread.sleep(ms)`,
  `wait(ms)`, `join(ms)`. Wakes by itself eventually.
- **TERMINATED** - `run()` finished. Nothing revives it.

The practical use: when your service "does nothing," a thread dump
(`jstack`, or Ctrl-\ on Linux) shows you *where* threads are parked. A pile of
threads in `TIMED_WAITING` inside `sleep` is a design smell; a pile in
`BLOCKED` on one lock is a contention problem - and §13.4 is how those start.

## 13.4 The race condition - and `synchronized`

Here is the whole problem in twenty lines. Two threads each add 100 000 to a
shared counter:

```java
public class Race {
    static int count = 0;                       // shared mutable state

    public static void main(String[] args) throws InterruptedException {
        Runnable task = () -> {
            for (int i = 0; i < 100_000; i++) {
                count++;                        // read, add 1, write back
            }
        };
        Thread a = new Thread(task);
        Thread b = new Thread(task);
        a.start();
        b.start();
        a.join();
        b.join();
        System.out.println(count);
    }
}
// Output: 143891    <- run it again: 167432, 200000, 121005...
// The expected answer is 200000. It is not rare. It is typical.
```

`count++` is not one operation. It is three: **read** the value, **add** one,
**write** it back. Nothing stops thread A between A's read and A's write - B
can read the same old value, and one of the two increments evaporates:

```
   count = 999
   thread A: read 999                thread B: read 999
   thread A: add → 1000              thread B: add → 1000
   thread A: write 1000
   thread B: write 1000              ← A's +1 is gone; count went up by 1, not 2
```

That is a **race condition**: correctness depends on the timing of threads you
do not control. It is not hypothetical - it is why your counter, your inventory
deduction, and your session count are wrong under load and fine in testing.

**`synchronized`** fixes it by making the three steps one indivisible block.
Two forms, one lock:

```java
public class Safe {
    static int count = 0;
    static final Object LOCK = new Object();

    static void byMethod() {
        synchronized (countLock()) { count++; }   // block form: lock an object YOU own
    }
    static synchronized void byMethod2() { count++; }  // method form: lock is `this` (or the Class for static)
    static Object countLock() { return LOCK; }

    public static void main(String[] args) throws InterruptedException {
        Runnable task = () -> { for (int i = 0; i < 100_000; i++) byMethod(); };
        Thread a = new Thread(task), b = new Thread(task);
        a.start(); b.start(); a.join(); b.join();
        System.out.println(count);
    }
}
// Output: 200000   - every run
```

The rule to hold onto: **the lock lives on an object, and it is mutual
exclusion** - if thread A holds it, thread B blocks until A releases it
(BLOCKED state, §13.3). Two details that decide whether your lock works:

- `synchronized void m()` locks `this`; `static synchronized` locks the
  class **object** (`Safe.class`). Two methods that must not interleave must
  lock the *same* object - a mix of `this` and a private `LOCK` gives you two
  locks and no protection.
- Every thread entering the block must use the same lock instance. Locking on
  `new Object()` inside the method locks nothing, because each call gets a
  different object. (Locking on a `String` literal or `String.intern()` in old
  code works by accident of interning and invites collisions with library code
  - use a private final field and forget the whole question.)

`synchronized` also gives you more than exclusion: entering a synchronized
block flushes and reloads visible memory (the happens-before relationship), so
it fixes staleness too - one of the two problems, solved by one tool.

## 13.5 `volatile`, atomics, and `Lock`

Three more tools, each with a precise job. The distinction that people blur:
**`volatile` is about visibility, `synchronized` and atomics are about
atomicity.**

```java
static volatile boolean running = true;     // visibility: readers see the write promptly

// thread A (writer)
while (running) { work(); }                 // may cache `running` in a register forever...

// thread B (shut down)
running = false;                            // ...unless it's volatile: then every thread re-reads it
```

Without `volatile`, the JVM and CPU are free to keep a thread's view of
`running` in a CPU cache or register - the writer flips the field, and the
reader keeps looping on its stale copy. `volatile` forces each read to see the
latest write. What it does **not** do: make compound operations atomic.
`volatile int count; count++;` still loses updates - the read-modify-write is
still three steps, and `volatile` only guarantees each single read/write is
fresh. Visibility, not atomicity. For compound operations on a counter, the
tool is:

```java
import java.util.concurrent.atomic.AtomicInteger;

static final AtomicInteger counter = new AtomicInteger(0);

counter.incrementAndGet();     // read-modify-write, lock-free (CAS under the hood)
counter.addAndGet(5);
System.out.println(counter.get());
// Output: 6
```

`AtomicInteger` (and `AtomicLong`, `AtomicReference`, the whole
`java.util.concurrent.atomic` package) uses compare-and-set: it updates the
value only if it still holds what the thread just read, retrying otherwise -
all without locking a thread out. For counters and single-field state, atomics
are the cheapest correct answer.

When you need atomicity across *several* fields or statements, reach for
`ReentrantLock` - an explicit lock with three features `synchronized` lacks:

```java
import java.util.concurrent.locks.ReentrantLock;

static final ReentrantLock lock = new ReentrantLock();

void work() {
    if (lock.tryLock(100, TimeUnit.MILLISECONDS)) {   // give up instead of blocking forever
        try {
            // critical section: count++ across several fields
        } finally {
            lock.unlock();                            // ALWAYS here - one missing unlock wedges the lock
        }
    } else {
        fallback();                                   // someone else was in there too long
    }
}
// Output (contention): work() or fallback() - never a hang
```

- **`tryLock`** - attempt with optional timeout. A lock you can refuse cannot
  deadlock you in the same way (§13.6), and it lets you degrade instead of
  hanging.
- **Interruptibility** - `lockInterruptibly()` lets a waiting thread be
  cancelled via `interrupt()`, which `synchronized` does not support.
- **Fairness** (optional) - queue order instead of barging.

The honest default: `synchronized` is shorter, can't be forgotten (the exit is
structural), and is fully optimized by the JVM. Use `Lock` when you need
`tryLock`, timeouts, interruptible waits, or multiple condition queues -
otherwise the simpler tool.

## 13.6 Deadlock: the two-lock crime scene

Deadlock is two threads each waiting for a lock the other holds. Neither ever
proceeds:

```java
import java.util.concurrent.locks.ReentrantLock;

public class Deadlock {
    static final ReentrantLock A = new ReentrantLock();
    static final ReentrantLock B = new ReentrantLock();

    public static void main(String[] args) throws InterruptedException {
        Thread t1 = new Thread(() -> {
            A.lock(); sleep(50);
            B.lock();                    // waits for t2 ... which waits for us
            System.out.println("t1 got both");
            B.unlock(); A.unlock();
        });
        Thread t2 = new Thread(() -> {
            B.lock(); sleep(50);
            A.lock();                    // waits for t1 ... which waits for us
            System.out.println("t2 got both");
            A.unlock(); B.unlock();
        });
        t1.start(); t2.start();
        t1.join(1000); t2.join(1000);
        System.out.println("t1=" + t1.getState() + " t2=" + t2.getState());
    }
    static void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) {} }
}
// Output: t1=TIMED_WAITING t2=TIMED_WAITING   <- or BLOCKED; nobody printed "got both"
```

The four conditions (Coffman conditions) are all present: mutual exclusion
(each lock is exclusive), hold-and-wait (t1 holds A while waiting for B),
no preemption (locks aren't taken back), circular wait (t1 → B → t2 → A → t1).
Break any one and you're safe - and the cheapest one to break is **ordering**:

```
   BAD (circular)                     GOOD (total order)
   t1: lock A → lock B                t1: lock A → lock B
   t2: lock B → lock A                t2: lock A → lock B    ← same order, always
        ▲    ▲                             ▲
        └────┘  each waits for the        no cycle: whoever gets A first
        other's first lock                simply proceeds, the other blocks at A
```

The fix in code is a convention, not a keyword: **every code path acquires
locks in the same global order** (alphabetical, by id, by object hash - pick
one and write it down). With `tryLock` you get a second defense: try both,
release everything and retry on failure, so a wait can never become permanent.
Deadlock is rare in dev and famous in production: it needs two threads to hit
the exact interleaving - design it out by ordering, detect it with a thread
dump when a service wedges.

## 13.7 Executors, `Future`, and `CompletableFuture`

Creating a raw `Thread` per task does not scale: a few thousand threads cost
real memory (each has a stack) and real scheduling overhead. The answer is a
pool - an **executor** that hands your tasks to a fixed set of threads:

```java
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class Pool {
    public static void main(String[] args) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(4);

        Future<Integer> f = pool.submit(() -> {
            Thread.sleep(100);              // pretend this is slow work
            return 40 + 2;                  // a VALUE, not just a void run()
        });

        System.out.println("submitted");
        System.out.println("result=" + f.get());   // blocks until the task finishes

        pool.shutdown();                     // stops accepting new tasks; finishes queued ones
        // pool.shutdownNow()                // tries to interrupt them too
        System.out.println("done=" + pool.isTerminated());
    }
}
// Output: submitted
//         result=42
//         done=true
```

The shape is always the same: create the pool once (it outlives any single
task), `submit` tasks that return values, and `shutdown()` when you're done -
a pool with no shutdown is a thread leak, and the JVM won't exit.

- **`submit` vs `execute`:** `submit` wraps your task in something that can
  produce a `Future`; `execute` is the old void-only form. New code submits.
- **`Future<T>`** is a placeholder for a value that doesn't exist yet:
  `get()` blocks until it's ready (and rethrows the task's exception, which is
  usually what you want), `cancel(true)` asks it to stop.
- **`Executors.newFixedThreadPool(n)`** is the one to know first. Others:
  `newCachedThreadPool` (threads on demand - fine for short tasks, a thundering
  herd under load), `newSingleThreadExecutor` (ordering guarantee),
  `newScheduledThreadPool` (delayed and repeating tasks).

`CompletableFuture` is the same idea taken further - compose work that happens
asynchronously instead of blocking on `get()`:

```java
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class Compose {
    public static void main(String[] args) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CompletableFuture<String> page =
            CompletableFuture.supplyAsync(() -> {
                Thread.sleep(50);                  // "fetch a URL"
                return "<html>hi</html>";
            }, pool)
            .thenApply(String::length)              // chain: the result feeds the next step
            .thenApply(len -> "bytes=" + len)
            .exceptionally(e -> "failed: " + e);   // one handler for anything upstream

        System.out.println(page.join());            // non-blocking wait at the end
        pool.shutdown();
    }
}
// Output: bytes=18
```

`supplyAsync` creates the future, `thenApply` maps its value, `thenCompose`
chains futures-of-futures (the flatMap of this world), `thenCombine` joins two,
`exceptionally`/`handle` recover. It is more ceremony than a `Future` when the
work is straight-line - use it when steps run on different pools or when you
must *not* block a thread while waiting. Before either: `wait()`/`notify()` on
plain objects is the 1996 API for "wake me when this changes" - you'll meet it
in old code, and it is error-prone (spurious wakeups, always `wait` in a
`while`, never an `if`). For new code the higher-level tools are the correct
layer: they make the notification protocol someone else's problem.

## 13.8 Thread-safe collections - and immutability

`ArrayList` under two threads is the same race as §13.4 with worse symptoms:
corrupted internal arrays, infinite loops in old JDKs, `IndexOutOfBounds` from
code that "shouldn't" throw it. You have three answers, in order of how much
they cost you.

**1. Immutability - the cheapest synchronization there is.** An object with no
mutable state has nothing to race on: every thread reads the same values, no
lock, no atomics. `String` is the proof you use daily. The recipe is in
[chapter 6](06-objects-and-classes.md): `final` fields, no setters, no
escaping `this` in the constructor. Share immutable things freely and most of
this chapter stops applying to them.

**2. Concurrent collections** - designed for sharing, with their own
concurrency baked in:

```java
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class Collections2 {
    public static void main(String[] args) throws Exception {
        Map<String, Integer> scores = new ConcurrentHashMap<>();
        scores.put("ada", 10);
        scores.put("linus", 9);
        // atomic read-or-create - the pattern getOrDefault can't do race-free
        scores.computeIfAbsent("ada", k -> 99);
        System.out.println(scores.get("ada") + " " + scores.size());

        CopyOnWriteArrayList<String> listeners = new CopyOnWriteArrayList<>();
        listeners.add("onLoad");
        for (String s : listeners) { System.out.println("notified: " + s); }
        // iteration sees a SNAPSHOT - safe to iterate while another thread writes
        ExecutorService pool = Executors.newFixedThreadPool(2);
        pool.submit(() -> listeners.add("onSave"));
        pool.submit(() -> listeners.add("onError"));
        Thread.sleep(50);
        pool.shutdown();
        System.out.println("listeners=" + listeners.size());
    }
}
// Output: 10 2
//         notified: onLoad
//         listeners=3
```

- **`ConcurrentHashMap`** - the default shared map. `put`, `get`, and
  `computeIfAbsent` are safe; iteration is weakly consistent (may or may not
  see concurrent writes, never throws, never corrupts). Replaces the old
  `Collections.synchronizedMap`, which serializes *everything* including reads.
- **`CopyOnWriteArrayList`** - every write copies the whole array. Reads are
  free, writes are expensive: perfect for listener lists that are iterated
  constantly and changed rarely - wrong for a list you add to in a loop.
- **`CopyOnWriteArraySet`**, `ConcurrentLinkedQueue`,
  `ConcurrentSkipListMap` follow the same logic: pick by read/write ratio.

**3. Guarded access** - when the operation spans a collection and other state,
one `synchronized` block around the whole thing, on a lock everyone agrees on
(§13.4). Collections make single operations safe; *sequences* of operations
(check-then-act: `if (!map.contains(k)) map.put(k, v)`) are still yours to
guard - `computeIfAbsent` exists precisely to make that sequence one safe call.

One more member worth its own paragraph: **`ThreadLocal`** gives each thread
its own instance of a variable - the old way to keep a `DateFormat` or a
non-thread-safe formatter without contention or locking:

```java
static final ThreadLocal<java.text.SimpleDateFormat> FMT =
    ThreadLocal.withInitial(() -> new java.text.SimpleDateFormat("yyyy-MM-dd"));
// each thread gets its OWN SimpleDateFormat - no sharing, no lock
// FMT.get().format(someDate)   - and you must remember FMT.remove() in pooled threads
```

The caution is real: threads in a pool are reused, so a `ThreadLocal` that
accumulates data is a **memory leak** that grows per task and is never freed -
always `remove()` in a `finally`. And a `ThreadLocal` per thread defeats
sharing on purpose, so it is a fix for contention, not a design to build on.

## 13.9 Virtual threads (Java 21) - and the checklist

For thirty years one Java thread mapped to one OS thread, so a pool of 10 000
blocking tasks meant 10 000 OS threads - each with a stack, each costing
scheduler time. **Virtual threads** (Java 21, from Project Loom) decouple the
two: thousands or millions of *virtual* threads are multiplexed onto a small
handful of OS threads by the JVM.

```java
// Java 21+
public class VirtualDemo {
    public static void main(String[] args) throws Exception {
        // the old way still works - and new code just does this:
        try (var pool = java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor()) {
            var futures = java.util.stream.IntStream.range(0, 10_000)
                    .mapToObj(i -> pool.submit(() -> {
                        Thread.sleep(100);            // 10k blocking tasks, 100ms each
                        return i;
                    }))
                    .toList();
            int done = futures.size();
            System.out.println("submitted=" + done);
        }   // executor closes: all virtual threads finished

        Thread vt = Thread.ofVirtual().start(() ->
                System.out.println("hello from " + Thread.currentThread()));
        vt.join();
    }
}
// Output: submitted=10000
//         hello from Thread[#22,virtual]/main
```

When they help: **lots of tasks that spend their time blocked** - I/O on
sockets, files, databases, `Thread.sleep`, HTTP calls. Ten thousand
`Thread.sleep(100)` tasks on a `newFixedThreadPool(4)` take ten seconds; on
virtual threads they take about 100 ms, because blocking a virtual thread
releases its underlying carrier instead of parking an OS thread. This is the
biggest change to Java concurrency in two decades, and it makes the naive
"thread per connection" server style correct again.

When they don't help: **heavy CPU work.** A virtual thread burning cores is
still just a thread on a carrier - you get no extra parallelism, and
thread-per-task just adds scheduling overhead. For compute-bound work, the
answer is still a fixed pool sized to your cores. Virtual threads are *not* a
parallelism feature: they don't make `count++` safe (§13.4) or thread-unsafe
code safe. And pins (blocking calls that hold a carrier, mostly native-code
JDBC in older drivers) are worth knowing about before you rewrite a service.

**The checklist** - the whole chapter in one list:

- **Shared mutable state is the entire problem.** If two threads can see a
  variable and either can change it, you need one of the tools below. No
  sharing, no race, no locks - which is why immutability (§13.8, and the
  immutable-class recipe in [chapter 6](06-objects-and-classes.md)) is the
  cheapest fix.
- Prefer **immutable** data and **thread-safe collections** first.
- For compound updates on one value: **atomics** (`AtomicInteger`).
- For compound updates across several values: **`synchronized`** (or `Lock`
  when you need `tryLock`/timeouts).
- For visibility of a flag: **`volatile`** - and never for counters.
- Order your lock acquisition to make **deadlock** structurally impossible;
  never invent locks inside the critical section.
- Don't create threads by hand in application code - **executors** own the
  threads; you own the tasks. `shutdown()` them.
- Blocking on many tasks? **Virtual threads** (Java 21+). CPU-bound? Fixed
  pool sized to cores.
- When it still breaks: thread dump, find the state (§13.3), find the lock.

## Where this shows up in real projects

1. **Web servers.** Every request is a task; the pool (or virtual threads,
   §13.9) is the whole concurrency model of every JVM framework you use.
2. **Batch jobs that fan out.** Submit 500 records to a `FixedThreadPool` of
   8, collect `Future`s, `shutdown()` - the shape of §13.7 in every ETL script.
3. **Counters and metrics.** Hits, errors, active sessions: `AtomicInteger`
   everywhere, because `++` on a plain int loses updates under load (§13.4).
4. **Cache invalidation.** `ConcurrentHashMap.computeIfAbsent` to build a
   value once even when ten threads ask simultaneously.
5. **Shutdown hooks.** A `volatile boolean running` flag that a separate
   thread flips - visibility without locks (§13.5).
6. **Listener registries.** `CopyOnWriteArrayList` for UI callbacks and event
   handlers that are iterated far more than they change (§13.8).
7. **A service that "sometimes" hangs in production.** Thread dump → threads
   stuck in `BLOCKED` on one lock, or a circular wait (§13.3, §13.6).
8. **Integration code calling HTTP per item.** The case virtual threads were
   made for: 10 000 blocking calls, one per virtual thread (§13.9).

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| Counter/inventory total is low under load, correct in tests | `count++` is read-modify-write; another thread interleaves | `synchronized` on one shared lock, or `AtomicInteger.incrementAndGet()` |
| Two threads lock "the same" state but don't exclude each other | They lock different objects (`this` vs a local `new Object()`, or a fresh `String`) | One private `final` lock object, used by every path - or one `synchronized` method |
| A flag write is ignored by the reading thread | The reader caches a non-`volatile` field in a register | `volatile boolean` - visibility only, not atomicity |
| `volatile int count; count++` still loses updates | `volatile` guarantees visibility, not the read-modify-write as a whole | `AtomicInteger` for compound updates |
| Service wedges; thread dump shows two threads each `BLOCKED` on a lock the other holds | Circular wait: opposite lock acquisition order | One global lock order for every path; or `tryLock` with release-and-retry |
| A pool's threads never die and the JVM won't exit | `shutdown()` was never called | `shutdown()` when work is done; `shutdownNow()` to interrupt |
| `t.run()` "starts" a thread but work happens on the caller | `run()` is a normal method call; only `start()` creates a thread | Call `start()`, or better, hand the `Runnable` to an executor |
| `Future.get()` blocks forever | The task threw or never finished; no timeout on the call | `get(timeout, unit)`, check `isDone()`, handle the rethrown exception |
| `ThreadLocal` grows memory in a pooled thread | Thread reuse accumulates instances; nothing calls `remove()` | `try { ... } finally { tl.remove(); }` |
| 10 000 OS threads crash or thrash the box | One OS thread per task at scale | Virtual threads for blocking tasks (Java 21+), fixed pool sized to cores for CPU work |
| Iterating a shared `ArrayList` throws or corrupts | It isn't thread-safe; concurrent structural modification | `ConcurrentHashMap`/`CopyOnWriteArrayList`, or iterate under the lock |

## Practice

1. Run the `Race` program from §13.4 ten times. **Observe:** at least a few
   runs print something other than `200000` - the race needs no special
   timing, just luck. Then wrap the loop body in `synchronized (LOCK)` and run
   ten more. **Observe:** `200000` every time.
2. Take the racy `count++`, make the field `volatile`, and run again.
   **Observe:** still wrong (often) - visibility is fixed, atomicity is not.
   Then switch to `AtomicInteger` and see the correct answer return.
3. Print `Thread.currentThread().getState()` from inside a method that waits on
   a lock held by another thread. **Observe:** `BLOCKED` - and with
   `Thread.sleep(500)` instead, `TIMED_WAITING`. The states in §13.3 are real
   and observable.
4. Recreate the §13.6 deadlock on purpose, then fix it by making both threads
   acquire A before B. **Observe:** both print "got both" and finish - the
   ordering convention alone broke the cycle.
5. Submit 100 tasks sleeping 50 ms each to `newFixedThreadPool(4)` and time the
   batch; then to `newVirtualThreadPerTaskExecutor()` and time it.
   **Observe:** ~1.3 s vs ~50 ms - blocking tasks are exactly what virtual
   threads are for (Java 21+).
6. Put 10 000 `put`s from four threads into a plain `HashMap` vs a
   `ConcurrentHashMap`. **Observe:** the plain map may lose entries or throw -
   and even when it doesn't, `computeIfAbsent` shows the race-free
   check-then-act pattern in one call.
7. Write a program that starts a thread reading a `volatile boolean` in a
   loop, then sets it to `false` from `main`. **Observe:** the loop exits
   promptly. Remove `volatile` and add a `System.out` inside the loop to slow
   the reader. **Observe:** the reader can spin for a long time on the stale
   cached value.

## Questions

1. Contrast a thread and a process in plain words. What does each own, and
   what do threads of one process share?
2. Why is `Runnable` preferred over subclassing `Thread`? What goes wrong when
   you call `t.run()` instead of `t.start()`?
3. Draw the thread state diagram from memory. Which state means "waiting for a
   lock," and which means "sleeping for a known time"?
4. Why is `count++` not atomic? Walk through the interleaving that loses an
   update, and name the fix for a counter specifically.
5. What is the precise difference between `volatile` and `synchronized`? Give
   a field each is the right tool for.
6. Your service is deadlocked. Name the four conditions that must all hold,
   and describe the ordering rule that breaks one of them.
7. `submit` vs `execute` on an executor, and `Future.get()`'s two jobs
   (value and exception). Why must a pool be shut down?
8. When do virtual threads help and when do they not? What problem does the
   checklist say is the *whole* of thread safety?

## Answers

1. **A process owns memory; threads share it.** Each process has its own
   address space and OS resources; a thread runs inside one process and shares
   its heap and statics, but keeps a private stack of frames and locals.
   Sharing makes threads cheap to create and free to communicate - and is
   exactly why coordination (§13.4) is the whole difficulty.

   ```java
   System.out.println(Thread.currentThread().getName() + " on " + Runtime.getRuntime().availableProcessors() + " cores");
   // Output: main on 8 cores   - the main method is itself one thread of one JVM process
   ```

2. **`Runnable` is the job, `Thread` is the worker** - separating them lets
   the same task run on a pool, a test, or an executor, and it composes with
   your own inheritance. `t.run()` is an ordinary method call: it executes
   synchronously on the *calling* thread, so no thread ever starts;
   `t.start()` is what creates the OS thread and calls `run()` on it.

   ```java
   Runnable r = () -> System.out.println(Thread.currentThread().getName());
   r.run();                    // Output: main   - ran right here
   new Thread(r).start();      // Output: Thread-0   - a real new thread
   ```

3. **NEW → RUNNABLE → (BLOCKED | WAITING | TIMED_WAITING) → TERMINATED.**

   ```
   BLOCKED        = waiting to enter a synchronized section; the lock is held
   TIMED_WAITING  = parked with a clock: sleep(ms), wait(ms), join(ms)
   WAITING       = parked with no clock: wait(), join() - until someone wakes it
   ```

   `Thread.getState()` returns exactly these; a thread dump is these states
   for every thread at once.

4. **`count++` is read → add → write.** Thread A reads 999; thread B reads
   999; A writes 1000; B writes 1000 - one increment vanished. The fix for a
   counter is an atomic class, because it performs the whole sequence as one
   compare-and-set loop:

   ```java
   static final AtomicInteger c = new AtomicInteger();
   c.incrementAndGet(); c.incrementAndGet();
   System.out.println(c.get());
   // Output: 2   - no interleaving can lose an update
   ```

5. **`volatile` = visibility:** every read sees the latest write, no caching
   - right for a flag (`volatile boolean running`) where one thread writes and
   others read. It does not make compound operations atomic. **`synchronized`
   = mutual exclusion plus visibility:** only one thread runs the block, and
   memory is flushed on entry/exit - right for multi-step updates
   (`synchronized` on a shared lock around a check-then-act).

6. **The four conditions:** mutual exclusion, hold-and-wait, no preemption,
   circular wait. The design fix breaks circular wait: **impose one global
   lock order** - every path acquires locks in the same sequence (say,
   alphabetical by lock name), so the waits can never form a cycle; whoever
   gets the first lock proceeds, everyone else queues behind it. `tryLock`
   with release-and-retry is the second line of defense.

7. **`execute` takes a void task; `submit` returns a `Future`** for the
   result. **`Future.get()` does two jobs:** it blocks until the value is
   ready, and it rethrows whatever exception the task threw - so errors don't
   vanish into the pool. A pool must be `shutdown()` because its threads are
   non-daemon: the JVM waits for them, so a forgotten pool is a program that
   never exits.

8. **Virtual threads help when tasks block** (I/O, sleeps, HTTP) - thousands
   of them, cheap, because blocking releases the carrier. They don't help
   compute-bound work and don't make unsafe code safe. The checklist's root:
   **shared mutable state is the whole problem** - no sharing, no race;
   immutability and thread-safe collections first.

## What you know now

- Threads vs processes: shared heap, private stacks - and why sharing is both
  the feature and the hazard.
- Creating threads the right way (`Runnable` + `start()`, never `run()`), and
  why `join()` keeps `main` from racing the exit.
- The six thread states and what a thread dump is telling you when a service
  wedges.
- Race conditions seen first-hand: the lost-update interleaving, and
  `synchronized`'s lock-is-on-an-object rule (one lock, every path).
- `volatile` for visibility vs atomics/`synchronized` for atomicity - the
  distinction that separates a fixed bug from a rare bug.
- `ReentrantLock`: `tryLock`, timeouts, interruptibility - and when the plain
  `synchronized` keyword is still the better tool.
- Deadlock's four conditions and the lock-ordering rule that breaks circular
  wait.
- Executors, `Future`, and `CompletableFuture` as the layer above raw threads -
  plus why `wait/notify` stays in the past.
- Thread-safe collections by read/write ratio, immutability as the cheapest
  synchronization ([chapter 6](06-objects-and-classes.md)), `ThreadLocal` with
  its leak warning.
- Virtual threads (Java 21): a fix for blocking I/O at scale, not for CPU work
  - and the checklist that reduces all of it to shared mutable state.

Next: [Modern Java features](14-modern-java-features.md) - `var`, text
blocks, records, sealed classes, and the switch that returns values.
