---
layout: default
title: Exceptions and error handling
parent: Java
nav_order: 9
---

# Exceptions and error handling

Most first programs handle errors by pretending they won't happen. Then the
input is empty, the file is missing, the port is taken, and the program dies
with a raw stack trace that tells the user nothing and tells you only half.
Java's answer is exceptions: a second channel for failure that the compiler can
see and the runtime unwinds for you.

This chapter covers that channel end to end: why it beats return codes, the
hierarchy every exception you will ever meet comes from, the checked-vs-unchecked
split (with the honest argument about whether the split was a good idea), the
exact semantics of `try`/`catch`/`finally` including the `return` gotcha, and
the modern try-with-resources form you should be using for anything that closes.

Then the parts people get wrong in production: swallowing failures with an empty
`catch`, catching `Exception` when you meant one type, using exceptions as
control flow, and the three-way decision every `catch` block eventually makes -
handle it, wrap it with context, or let it fly. Last: how to read a stack trace
from top to bottom so you know which line to open first.

## 9.1 Why exceptions exist

The old way to signal failure is a return code: the function returns `-1`, or
`null`, or a `false`, and the caller is responsible for noticing. The problem is
that every function in the chain has to notice, and people don't:

```java
Config loadConfig(String path) {
    File f = new File(path);
    if (!f.exists()) return null;          // caller must check...
    Config c = parse(f);
    if (c == null) return null;            // ...and check again...
    return c;
}
// one forgotten `if (c == null)` upstream and you are debugging a NullPointerException
// three frames away from the real cause
```

An exception breaks that chain. When `throw` executes, control jumps straight
to the nearest `catch` that matches, and every frame in between is skipped -
they don't get to forget anything, because they were never given the chance:

```java
public class Demo {
    public static void main(String[] args) {
        try {
            handleRequest("config.txt");
        } catch (IOException e) {
            System.out.println("failed: " + e.getMessage());
        }
    }

    static void handleRequest(String file) throws IOException {
        readFile(file);            // no check here - it doesn't need one
    }

    static void readFile(String file) throws IOException {
        throw new IOException("no such file: " + file);
    }
}
// Output: failed: no such file: config.txt
```

Three frames, one `catch`. The middle method is untouched by the failure, which
is the point: it doesn't know what a file is and shouldn't have to care. The
failure travels to a frame that *can* do something about it.

Be honest about the boundary, though. Exceptions are for *exceptional* things -
situations where continuing normally is impossible. Expected outcomes (is this
login valid, does the list have elements, should this button be enabled) belong
to return values: `boolean`, `Optional`, an empty list. When you use an
exception for an outcome you check on every single call, you have built a slow
return code.

## 9.2 The throwable hierarchy

Everything you can `throw` descends from `java.lang.Throwable`, which splits
into two branches with very different jobs:

```
Throwable
├── Error                         ← the JVM is in trouble: do not catch
│   ├── OutOfMemoryError
│   ├── StackOverflowError
│   ├── InternalError
│   └── AssertionError            ← what `assert` throws
│
└── Exception                     ← conditions your program might meet
    ├── IOException               ← checked
    ├── SQLException              ← checked
    ├── ReflectiveOperationException  ← checked
    ├── InterruptedException      ← checked
    └── RuntimeException          ← unchecked (the common bugs)
        ├── NullPointerException
        ├── ArrayIndexOutOfBoundsException
        ├── ClassCastException
        ├── ArithmeticException
        ├── IllegalStateException
        └── IllegalArgumentException
            └── NumberFormatException
```

The split that matters:

- **`Error` means the JVM or the platform failed.** Out of memory, stack
  exhausted, a class file is broken. Your code cannot meaningfully recover, so
  you do not catch these (§9.8).
- **`Exception` means something happened your code could meet.** Some of them
  are recoverable (`IOException`: retry, fall back to a cache); some are bugs
  (`NullPointerException`: fix the code).
- **`RuntimeException` and its subclasses are unchecked** - the compiler does
  not make you catch or declare them. Everything else under `Exception` is
  **checked** (§9.3).

Two consequences of this tree are worth naming. First, `catch (Exception)` is
legal and catches every checked *and* unchecked exception - which sounds
convenient and usually isn't. Second, `catch (Throwable)` compiles too, and
swallows `Error` as well; that is how clean crashes turn into corrupted state.

## 9.3 Checked vs unchecked - and the honest debate

A **checked** exception is enforced by the compiler at two points: the code
that *throws* it must declare it with `throws`, and the code that *calls* it
must either catch it or declare it too. If neither happens, the file does not
compile:

```java
static void load() {
    readFile("a.txt");    // does not compile: unhandled exception FileNotFoundException
}

static void readFile(String path) throws FileNotFoundException { ... }
```

So the compiler walks the whole call chain on your behalf. That is the promise:
you cannot write code that silently ignores a documented failure mode.

The honest part: **the promise is broken in practice.** Checked exceptions
force recovery decisions onto the frame that *notices* the error, which is
rarely the frame that can *fix* it - a repository method that throws
`SQLException` has no idea whether the right response is a retry, a fallback
query, or telling the user the report is unavailable. So large frameworks
(Java's own persistence and servlet APIs, most modern ones) quietly convert
checked exceptions into unchecked ones at their boundaries, and the checked
declaration survives only as ceremony. C#, Python, Kotlin and Go all declined
the feature entirely.

Where does that leave you? Use this rule:

| Situation | Kind | Why |
| --- | --- | --- |
| Programming bug (`NullPointerException`, bad argument, wrong state) | Unchecked (`RuntimeException`) | The caller *cannot* do anything except fix the code |
| Domain failure the caller might act on (`OrderNotFound`, `InsufficientStock`) | Unchecked (your own class) | Your API, your contract - modern Java style |
| Recoverable environmental failure the caller must handle (`IOException`) | Checked | The compiler is genuinely useful here: it reminds every frame |
| The JVM itself is broken (`Error`) | Do not catch | No frame can do anything about it |

That middle row is the modern consensus: custom exceptions extend
`RuntimeException` unless you have a concrete reason not to. Checked
exceptions earn their keep at genuine I/O boundaries, not everywhere.

## 9.4 `try`/`catch`/`finally` - and the two gotchas

The shape: `try` wraps code that might throw, `catch` handles it, `finally`
cleans up. The runtime picks the **first** `catch` whose type matches, top to
bottom - and here is gotcha number one:

```java
try {
    parse(input);
} catch (NumberFormatException e) {   // subclass first...
    useDefault();
} catch (RuntimeException e) {        // ...superclass second. Swap these two lines
    logBug();                         // and the file does not compile:
}                                    // "exception NumberFormatException is already caught"
```

The compiler knows `NumberFormatException` *is a* `RuntimeException`, so a
superclass-first order would make the second clause unreachable. Narrow first,
broad second - always.

`finally` runs on **every** exit from the `try`: normal completion, `return`,
an exception, `break`, `continue`. Even a `return` inside `try` cannot skip it:

```java
public class FinallyDemo {
    public static void main(String[] args) {
        System.out.println(compute());
    }

    static int compute() {
        try {
            return 1;
        } finally {
            System.out.println("finally ran");   // runs before the 1 leaves
        }
    }
}
// Output:
// finally ran
// 1
```

Gotcha number two follows from that: **a `return` inside `finally` overrides
everything.** It discards the value the `try` was returning, and - worse - it
silently swallows an exception that was in flight. The method just... returns:

```java
static int sneaky() {
    try {
        return 1;
    } finally {
        return 2;      // the 1 never happens - and an exception here would vanish too
    }
}
// Output: 2
```

Never write `return`, `break`, or `continue` inside a `finally`. Use `finally`
for closing, logging, and rolling back - statements with no opinion about the
outcome. (The `try`-with-resources form in §9.5 removes most of the reasons to
write `finally` at all.)

## 9.5 Try-with-resources - the modern way

Anything you open, you must close - in reverse order, after the body, even when
the body throws. Written by hand that's nested `try`/`finally` soup where a
mistake leaks a file handle. Java 7+ collapses it:

```java
static void copy(String from, String to) throws IOException {
    try (BufferedReader in = Files.newBufferedReader(Path.of(from));
         BufferedWriter out = Files.newBufferedWriter(Path.of(to))) {
        String line;
        while ((line = in.readLine()) != null) {
            out.write(line);
            out.newLine();
        }
    }   // both closed here, in reverse declaration order, even if readLine throws
}
```

The rule is one line: any class implementing `AutoCloseable` (that's every
`Reader`, `Writer`, `Stream`, `Socket`, `Connection` in the JDK) can appear in
the parentheses of `try`. Closing is automatic, order is automatic, and a
`finally` block is not in your future.

Now the detail that makes it better than hand-rolled cleanup: **suppressed
exceptions.** If the body throws *and* `close()` also throws, you have two
failures and one slot. The body's exception is what propagates; the close
failure is attached to it instead of being lost (or worse, replacing it):

```java
public class SuppressedDemo {
    public static void main(String[] args) {
        try (AutoCloseable r = () -> { throw new IOException("close failed"); }) {
            throw new IllegalStateException("body failed");
        } catch (Exception e) {
            System.out.println(e);                       // the real failure
            for (Throwable s : e.getSuppressed()) {      // the one from close()
                System.out.println("  suppressed: " + s);
            }
        }
    }
}
// Output:
// java.lang.IllegalStateException: body failed
//   suppressed: java.io.IOException: close failed
```

That is why hand-rolled `finally { in.close(); }` is worse than it looks: if
`close()` throws there, it either masks the body's exception or gets lost
entirely. The JVM keeps both, and prints `Suppressed:` lines in the stack
trace so nothing disappears.

## 9.6 Throwing, declaring, and making your own

`throw` makes one; `throws` *declares* one - `throw` is a statement, `throws`
is part of the method signature and appears in the header:

```java
static int clampAge(int age) {
    if (age < 0 || age > 150) {
        throw new IllegalArgumentException("age out of range: " + age);
    }
    return age;
}

static void placeOrder(String id) throws OrderNotFoundException {   // declares to callers
    if (!exists(id)) throw new OrderNotFoundException(id);
}
```

A checked exception in a `throw` must be covered by a `throws` clause or an
enclosing `try` - that is §9.3's enforcement firing. An unchecked one needs no
permission slip, which is exactly why it's the right base class for your own
domain errors.

**When to write your own exception:** when the failure has a name your
codebase's language uses. `RuntimeException` with a message works until your
caller needs to *react* - retry only `PaymentDeclinedException`, skip the row
on `MalformedRecordException`, show a specific screen for
`OrderNotFoundException`. One class, one meaning, one way to catch it:

```java
public class OrderNotFoundException extends RuntimeException {
    private final String orderId;

    public OrderNotFoundException(String orderId) {
        super("order not found: " + orderId);   // message lives with the class
        this.orderId = orderId;
    }

    public String getOrderId() { return orderId; }   // structured data for the handler
}
// Output (when thrown): com.bery.OrderNotFoundException: order not found: A-104
```

Notice both parts: the message is built by the constructor so it can never be
forgotten, and the interesting field is a getter so the caller doesn't have to
parse a string.

**Exception chaining** keeps the original failure alive when you rethrow
something new. Pass the cause to the constructor:

```java
try {
    port = Integer.parseInt(config.get("port"));
} catch (NumberFormatException e) {
    throw new ConfigException("bad port in " + path, e);   // cause kept
}
// ConfigException's stack trace ends with:
// Caused by: java.lang.NumberFormatException: For input string: "eighty"
```

If your exception class has no cause constructor, use `initCause` (only before
the stack trace is captured - the constructor is the cleaner road):

```java
ConfigException wrap = new ConfigException("bad config");
wrap.initCause(e);
throw wrap;
```

A caught exception whose cause is dropped is a debugged afternoon: the message
says *what* failed, the cause says *why*. Keep both.

## 9.7 The cost of exceptions - and the three sins

Creating an exception is expensive. `fillInStackTrace()` walks every live
frame on the thread and records it; you also allocate the object and, later,
the garbage collector reclaims it. Measured against a plain `return`, an
exception-driven path can cost an order of magnitude or more - easily enough to
matter in a loop over a million rows.

The lesson is not "exceptions are slow, avoid them" - it's **never use an
exception where a return value belongs.** Parsing that fails a thousand times
per second should return a sentinel or an `Optional`, not throw and catch:

```java
// control flow by exception - compiles, works, and burns the stack trace budget
try {
    index = list.indexOf(target);
} catch (Exception e) { }     // this is what it looks like when exceptions become loops

int index = list.indexOf(target);   // the return code that was there all along
```

The three sins, in the order they actually hurt:

**1. The empty `catch` - swallowing the error.**

```java
try {
    cache.put(key, value);
} catch (RuntimeException ignored) { }   // the bug is now invisible, forever
```

The exception was the system's only way of telling you something was wrong, and
you deleted the message. If you genuinely cannot handle it, rethrow it or log
it with enough context to act on. An empty block needs a comment explaining
*why* nothing happens, and that comment is usually a lie.

**2. Catching `Exception` when you meant one type.** `catch (Exception e)`
grabs the failures you anticipated *and* the ones you didn't - a
`NullPointerException` from a typo in the next line gets quietly converted into
"operation failed". Catch narrowly; let what you don't understand fly past you
to the handler that does.

**3. Catching to re-create a worse message.** If all your `catch` does is
`throw new RuntimeException(e.getMessage())`, you have thrown away the type,
the stack trace, and the cause for nothing. Wrap with the exception object as
the cause (§9.6), never with just the text.

The one pattern that makes `catch` earn its keep is input parsing - converting
a library exception into your domain's answer:

```java
static int parsePort(String input, int fallback) {
    try {
        return Integer.parseInt(input.trim());
    } catch (NumberFormatException e) {
        log.warn("bad port '{}', using {}", input, fallback);   // say it out loud
        return fallback;
    }
}
// Output (parsePort("eighty", 8080)): 8080 - plus a log line naming the bad value
```

The `catch` is justified: you can do something sensible (a default, a validation
message, skip this record), and you said what happened. That's the difference
between handling and swallowing.

## 9.8 Handle, wrap, or let it fly

Every `catch` block eventually makes one of three decisions. Make it
consciously:

```
something threw
├─ Can I finish the work anyway? ──────────▶ HANDLE it
│   (retry, use a default, skip this record,   do the recovery HERE,
│    fall back to the cache)                   log what you did
│
├─ Can't recover, but I know more about ───▶ WRAP it
│   the situation than the original           new MyException("while loading " + path, e)
│   exception does?                          rethrow with context, cause preserved
│
└─ Neither? ───────────────────────────────▶ LET IT FLY
    don't catch it at all - the method       declare it (checked) or just propagate;
    signature tells the caller it exists     someone upstream handles §9.8's row 1
```

**Handle** when this frame has a real recovery: a fallback file, a default
value, a retry with backoff, skipping one bad row out of ten thousand. Log the
recovery, not just the failure.

**Wrap** when the caller needs the *domain* story. `FileNotFoundException` for
`/etc/app/orders.json` means nothing to a controller; `RepositoryException:
could not read orders from /etc/app/orders.json` (with the original as cause)
means everything. One wrap, one new type, cause attached - never re-wrap the
same exception twice in a row.

**Let it fly** when you can neither recover nor improve the story. A `catch`
that only exists to satisfy the compiler is worse than no catch: it converts a
loud, specific failure into a quiet, vague one.

And the exceptions you must **not** catch, ever:

```java
try {
    runReport();
} catch (OutOfMemoryError e) { ... }      // no. the heap is gone; you need a heap.
catch (StackOverflowError e) { ... }      // no. the stack is gone; you need a stack.
catch (Throwable t) { ... }               // no - this catches both, plus everything else
```

These are `Error`, not `Exception`: the JVM is telling you it cannot keep its
own promises. Catching them lets the program limp on with half-built objects
and a corrupted heap, which is worse than dying - a crash is diagnosable, a
half-alive process is not. Let `Error` unwind to the top and kill the thread.
The rare exception is a top-level handler that logs and exits, and even that
one logs and *exits*.

## 9.9 Reading a stack trace, end to end

Here is a real-shaped trace. Read it in this order:

```
Exception in thread "main" java.lang.IllegalStateException: order total is negative: -5
    at com.bery.Order.total(Order.java:42)          ← line 42 of Order.java
    at com.bery.Invoice.render(Invoice.java:17)
    at com.bery.Main.main(Main.java:8)
Caused by: java.lang.ArithmeticException: / by zero
    at com.bery.Order.total(Order.java:40)
    ... 3 more
```

1. **The first line is the headline:** which exception, what message. The
   message your own code put there is often the whole answer - "order total is
   negative: -5" already tells you where to look.
2. **The top frame is the innermost frame** - the exact line where the
   throwable was *created*. Frames below it are the callers: read downward only
   until you leave your code and enter library frames (`java.base`, framework
   packages), because everything below that is context you didn't write.
3. **`... 3 more` is not an error.** Those frames were already printed in the
   parent trace above, so the JVM doesn't repeat them - it's a compressed
   duplicate, not missing information.
4. **`Caused by:` chains the original failure.** The exception you caught is
   often just the messenger; the *last* `Caused by` at the bottom is the root
   cause. In the trace above, `IllegalStateException` was thrown by your code,
   but `/ by zero` on `Order.java:40` is why - fix line 40, not line 42.
5. **`Suppressed:` lines** (from §9.5) are extra failures kept alongside the
   main one - almost always a `close()` that also failed. Read them after the
   `Caused by` chain; they rarely change the diagnosis but they explain a
   mystery "second exception" in logs.

The practical habit: **find the topmost frame that's your code, open that file
at that line, then walk the `Caused by` chain to the bottom for the reason.**
Where you are, and why - two questions, in that order, and most stack traces
take under a minute.

## Where this shows up in real projects

1. **Every file and network boundary.** `try`-with-resources around readers,
   writers, sockets, and connections - §9.5 is the default shape of I/O code,
   and chapter 12 ([I/O and persistence](12-io-and-persistence.md)) uses it
   throughout.
2. **Input validation at API edges.** `Integer.parseInt` wrapped and converted
   into a 400 response with a message a human can read (§9.7's pattern).
3. **Repository/service layers** wrapping low-level failures with domain
   context: `RepositoryException: could not load order A-104`, cause attached.
4. **Batch jobs** that skip bad rows: catch per record, log the record id,
   continue - the one place where a wide `catch` with a log line is correct.
5. **Framework boundaries.** Servlet, JDBC, and persistence APIs convert their
   checked exceptions to unchecked at the edge - which is why you see
   `DataAccessException` hierarchies instead of `SQLException` declarations.
6. **Bug tracking.** The stack trace is the ticket: "NullPointerException at
   Order.java:42" is a reproducible report; "the page broke" is not.
7. **Assertions and invariants.** `IllegalStateException` /
   `IllegalArgumentException` are how constructors and state machines say "you
   called me wrong" - the unchecked contract from §9.3.
8. **`Optional.get()` without a check** throws `NoSuchElementException` -
   chapter 11 shows the `orElseThrow` replacement that names the problem.
9. **Anything with a `finally` that returns.** You will meet `finally {
   return ... }` in old code; know that it is silently eating exceptions (§9.4).

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `finally` block never seems to affect the result - or worse, an exception vanishes | A `return` inside `finally` overrides the `try`'s value *and* swallows in-flight exceptions | Never `return`/`break`/`continue` inside `finally`; clean up only |
| Compile error: "exception X is already caught" | A `catch` for a superclass precedes the subclass | Order catches narrow to broad: `NumberFormatException` before `RuntimeException` |
| The file handle or connection stays open | Manual closing was skipped when the body threw, or `close()` sits in a `finally` that never ran | Try-with-resources on anything `AutoCloseable` (§9.5) |
| The original error is gone; the log only shows your wrapper | You rethrew with `new RuntimeException(e.getMessage())` | Wrap the exception *object* as the cause: `new MyException("while " + ctx, e)` |
| A failure happens somewhere far from the bug | An empty `catch` swallowed the one signal the system sent you | Log with context, rethrow, or handle for real; never `{ }` |
| A `NullPointerException` turned into "operation failed" | `catch (Exception e)` grabbed a bug along with the expected failure | Catch the specific type; let the rest fly |
| Exceptions in a tight loop make the program crawl | `fillInStackTrace` walks the whole stack on every throw | Use return values (`boolean`, `Optional`, sentinel) for expected outcomes |
| The JVM dies with `OutOfMemoryError` *after* your handler "recovered" | You caught an `Error` and let the half-broken process continue | Never catch `Error` or `Throwable` (except a log-and-exit at the very top) |
| Your custom exception's message is inconsistent between call sites | The message is written at each `throw`, so someone forgets a detail | Build the message in the exception's constructor; pass structured fields |
| `Caused by:` chain shows your wrapper but the root cause is missing | The cause argument was dropped during a rewrite of the throw | Always pass `e` to the constructor or call `initCause` |

Two of these deserve extra suspicion in review. The **empty catch** is the
silent one: nothing crashes, so nothing gets reported, and the bug surfaces
weeks later as wrong data. And **catching `Exception`** is the sneaky one: it
looks thorough and is actually a net that catches your own typos. Narrow
catches, loud logs, causes attached - that's the whole discipline.

## Practice

1. Write the `compute()` method from §9.4 with `return 1` in `try` and a print
   in `finally`. Then add `return 2;` to the `finally`. **Observe:** the output
   becomes `finally ran` followed by `2` - the `finally`'s return silently
   replaced the `try`'s.
2. Swap the two `catch` clauses from §9.4 (superclass first). **Observe:** the
   compiler refuses with "exception NumberFormatException is already caught" -
   catching order is a compile-time rule, not a style preference.
3. Open a `BufferedReader` in a manual `try`/`finally`, throw from the body,
   and also throw from `close()` by wrapping the reader. **Observe:** one of
   the two failures is lost or masks the other. Then rewrite it with
   try-with-resources and `getSuppressed()` - **Observe:** both failures
   appear, body first, close second.
4. Throw your own `OrderNotFoundException` from a method, catch it, print
   `e.getOrderId()`. Then throw it with a cause (`initCause`) and print the
   full stack trace. **Observe:** the trace ends with `Caused by:` naming the
   original exception.
5. Put `Thread.sleep` inside a loop of 100 000 iterations that throws and
   catches a fresh `Exception` - then replace it with an `if` and a `return`.
   Time both. **Observe:** the exception version is dramatically slower -
   `fillInStackTrace` is not free.
6. Write `catch (Exception e) { }` around code that then throws an
   `NullPointerException` from a typo. **Observe:** nothing happens at all -
   the bug is now invisible. Delete the catch and watch it surface with a full
   stack trace.
7. Force an `Error`: recurse without a base case inside a `catch (Throwable)`
   handler. **Observe:** even with `Throwable` caught, the stack is gone - the
   program cannot continue meaningfully, which is why §9.8 says let it fly.

## Questions

1. Why is an exception better than returning `-1` from a function three frames
   deep? What does the middle frame no longer have to do?
2. Draw the `Throwable` tree from memory. Which branch must you never catch,
   and why?
3. What does "checked" mean at compile time, at the throw site and at the
   call site? Give one example of each enforcement.
4. What is the honest criticism of checked exceptions, and what kind of
   failure do they still suit?
5. Why must a `catch (RuntimeException)` come *after* a
   `catch (NumberFormatException)` - what does the compiler say if you
   reverse them?
6. Does `finally` run when the `try` block executes `return`? What goes wrong
   when `finally` itself returns?
7. What happens to two failures - one in the `try` body, one in `close()` -
   under try-with-resources? Where does the second one end up?
8. Name the three decisions a `catch` block can make, and say which one
   applies when you can neither recover nor add context.

## Answers

1. **The exception unwinds the stack automatically.** Every frame between the
   throw and the matching `catch` is skipped, so intermediate methods don't
   need to check, remember, or propagate anything - a forgotten check in the
   middle is impossible because the middle never sees the value:

   ```java
   static void handle(String f) throws IOException { readFile(f); }  // no check, no care
   // Output (when readFile throws): control jumps straight to main's catch
   ```

2. **`Throwable` splits into `Error` and `Exception`.** `Error` (OOM,
   stack overflow) means the JVM itself failed - no frame can recover, so
   catching it only prolongs a broken process. `Exception` is your territory:

   ```
   Throwable
   ├── Error        ← never catch
   └── Exception
       ├── RuntimeException  ← unchecked bugs
       └── everything else   ← checked, must be declared
   ```

3. **Enforced at both ends.** A `throw` of a checked type must be declared:
   `void load() throws FileNotFoundException`. A call must cover it: either
   `try`/`catch` it, or propagate it with its own `throws`. Miss either and
   the file won't compile - that's the whole feature.

4. **The criticism:** the frame that must catch is rarely the frame that can
   fix it, so checked declarations get copied up call chains as ceremony (and
   whole frameworks convert them to unchecked at the boundary). They still
   suit genuine, recoverable I/O at boundaries where every caller really must
   decide retry vs. fail.

5. **`NumberFormatException` *is a* `RuntimeException`**, so the broad clause
   would make the narrow one unreachable - the compiler enforces it:

   ```java
   catch (RuntimeException e) { }                    // first...
   catch (NumberFormatException e) { }              // compile error: already caught
   ```

6. **Yes - `finally` always runs**, including during a `return` (the return
   value is computed, then `finally` runs, then the value leaves). A `return`
   *inside* `finally` overwrites that value and swallows any exception in
   flight - the method simply returns the `finally`'s value:

   ```java
   static int f() { try { return 1; } finally { return 2; } }
   // Output: 2   — and if the try had thrown, f() would still return 2
   ```

7. **Both are kept.** The body's exception propagates; the `close()` failure
   is attached via `addSuppressed` and appears as `Suppressed:` lines in the
   trace:

   ```java
   // Output:
   // java.lang.IllegalStateException: body failed
   //   suppressed: java.io.IOException: close failed
   ```

8. **Handle** (you can finish the work: retry, default, skip), **wrap** (you
   can't recover but you can add domain context - pass the cause), or **let it
   fly** (neither: don't catch; the signature tells the caller). Catching
   without one of those three reasons is a bug.

## What you know now

- Why exceptions beat return codes - the automatic unwind, and the honest
  line where return values are still the right tool.
- The `Throwable` tree: `Error` vs `Exception`, checked vs `RuntimeException`,
  and the two `catch` rules that fall out of it.
- `try`/`catch`/`finally` semantics: first-match catch order (compile-time
  enforced), `finally` on every exit, and why `return` inside `finally` is a
  trap.
- Try-with-resources: `AutoCloseable`, reverse-order closing, and suppressed
  exceptions keeping both failures alive.
- `throw` vs `throws`, when a custom exception is worth writing, and chaining
  causes with constructor or `initCause`.
- The cost of exceptions, the three sins (empty catch, `catch (Exception)`,
  message-only rethrow), and the handle/wrap/let-it-fly decision.
- Reading a stack trace top-down for *where* and down the `Caused by` chain
  for *why*.

Next: [Collections and generics](10-collections-and-generics.md) - the data
structures you reach for every day, and the generics that make them type-safe.
