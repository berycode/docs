---
layout: default
title: What Java actually is
parent: Java
nav_order: 1
---

# What Java actually is

Java was built around one promise: **write your program once, run it anywhere
that has a Java virtual machine.** That reads like marketing until you see the
mechanism, because the mechanism is genuinely clever. Java does not compile to
the machine code of your CPU. It compiles to *bytecode* - a small instruction
set for a computer that doesn't exist yet. The JVM - a real program, written
per platform - pretends to be that computer.

That one indirection is the whole design. It costs you a compile step you don't
get with a script, it costs some raw speed, and in exchange your `Main.class`
file runs unmodified on Windows, a Mac, a Linux server, or a phone. Everything
in this chapter follows from that decision: what the compiler produces, what the
runtime does with it, why your file must be named the way it's named, and what
all those words in `public static void main(String[] args)` actually mean.

We'll walk the pipeline end to end, dissect the smallest program Java will
accept keyword by keyword, and finish with the two skills that separate people
who have written Java from people who can debug it: knowing the file and
package rules the compiler enforces, and reading a stack trace without
flinching.

You'll want a JDK installed (version 17 or newer) and a terminal open. Every
command here runs as written.

## 1.1 Why Java exists: the virtual machine idea

Before Java, "write once, run anywhere" meant write once, recompile everywhere.
C compiles straight to machine code, and machine code is a contract with one
specific CPU - x86 instructions mean nothing to an ARM chip. Cross-platform
therefore meant maintaining parallel builds, `#ifdef` forests, and a second
testing pass.

Java's answer was to move the boundary. Instead of compiling to your machine's
instructions, `javac` compiles to **bytecode**: a compact, platform-neutral
instruction set stored in `.class` files. Bytecode doesn't target Intel or ARM.
It targets a small stack machine that only exists inside the JVM:

```
  your CPU's machine code          Java bytecode
  ─────────────────────            ─────────────────────
  mov eax, 5                       iconst_5
  add eax, 3                       iadd
  call 0x4011a0                    invokevirtual #7
       │                                │
       ▼                                ▼
  runs on ONE kind of chip         runs on a JVM, and there is a JVM
                                   for every chip you care about
```

Bytecode is the portable middle layer. The JVM is the adapter: one
implementation per platform, each reading the same `.class` file and doing
whatever its native instructions require. "Everywhere" is true because the
per-platform work was done once, inside the JVM, instead of once per program.

One distinction that pays off later: the JVM is a *specification*, not a single
program. HotSpot (the one you most likely run), OpenJ9, and GraalVM are separate
implementations passing the same conformance tests. So Java has two specs - the
language spec says what your source code means, the JVM spec says what bytecode
must do - and each implementation decides how to do it (JIT compiling, garbage
collection, and friends are [chapter 16](16-jvm-memory-and-performance.md)
territory). When someone says "the JVM," they mean an implementation of that
spec, not one blessed binary.

## 1.2 JDK, JRE, JVM: three acronyms, one nesting doll

You will download one thing and talk about three:

| Piece | What it is | Where it lives |
| --- | --- | --- |
| **JVM** | The engine that reads bytecode and executes it | Inside the runtime, one per platform |
| **JRE** | JVM + the standard class libraries (`java.lang`, `java.util`, ...) - the stuff you need to *run* programs | Was a separate download until Java 11; now folded into the JDK |
| **JDK** | JRE + the compiler and tools: `javac`, `jar`, `jdeps`, `jshell` | What you install to *write* programs |

Historical footnote that explains old Stack Overflow answers: until Java 11,
end users installed a JRE and developers installed a JDK, and the two were
separate downloads with version numbers that had to match. Now you install a
JDK, always, and everything else rides along.

Check what you have - the two versions must agree:

```bash
javac -version    # javac 17.0.9
java -version     # openjdk version "17.0.9" 2023-10-17
```

If `javac` says "command not found" but `java` works, you have a runtime
without the compiler (or only the runtime is on your `PATH`). Install a full
JDK and fix `PATH` before you blame the language.

## 1.3 Source to bytecode to your terminal: the pipeline

Two commands carry you from text file to running program:

```bash
javac Main.java    # compile: check the source, emit Main.class
java Main          # run: start the JVM, load Main.class, call main
```

Notice the asymmetry that confuses everyone on day one: `javac` takes the
*file* name (`Main.java`), `java` takes the *class* name (`Main`, no extension,
no path). You are telling the JVM which class to enter, not which file to open.

```
  Main.java ──javac──► Main.class ──java──► JVM ──► System.out ──► your terminal
  source           bytecode,           interprets,      │
  (text,          not machine         loads classes,   │
   human          code, portable      runs static      │
   readable)                          initializers     │
                                                 hot methods
                                                     │
                                                     ▼
                                              JIT compiles them to
                                              machine code for THIS cpu
```

Three facts about this pipeline:

- **`javac` checks, it doesn't run.** Nothing in your program executes during
  compilation. Type errors, missing classes, unimplemented abstract methods -
  all caught before your program gets a chance to misbehave.
- **`Main.class` is not executable by itself.** Double-clicking it does nothing
  useful. It's data: instructions for a JVM that hasn't started yet.
- **The JVM does the work at runtime**, including the JIT step at the bottom of
  the diagram - covered in §1.8.

For quick scripts, Java 11+ collapses the two steps into one:

```bash
java Main.java     # compiles in memory, runs, leaves no .class behind
```

Fine for one-file experiments and terrible for real projects (no incremental
compilation, no dependencies), but perfect for the scratch `Main.java` you'll
keep beside you through these chapters.

## 1.4 Anatomy of the smallest program

Here is essentially the least Java you can write:

```java
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello");
    }
}
// Output: Hello
```

Every word is load-bearing. One at a time, honestly:

1. **`public`** - access modifier. The JVM must reach this class from outside
   the package it lives in, and `main` must be reachable too. `public` on the
   class also means any other class in your project can use it (full access
   rules are [chapter 6](06-objects-and-classes.md)).
2. **`class`** - Java has no free-standing functions. Every method lives inside
   a class, `main` included. There is no "just run this file" mode in the
   language itself - only a convention about which class holds the entry point.
3. **`Main`** - the class name, and it is not optional decoration: it must
   match the file name (§1.5).
4. **`static`** - this method belongs to the *class*, not to an instance of it.
   The JVM needs an entry point it can call before any object exists, so `main`
   cannot require `new Main()` first. §1.7 unpacks this properly; it's also why
   calling an ordinary method from `main` without an object gives you the
   classic "non-static method cannot be referenced from a static context."
5. **`void`** - returns nothing. The JVM calls `main` and ignores the result,
   so there is no result to give.
6. **`String[] args`** - an array of `String`, the command-line arguments.
   `[]` means array; `String` is the type. The JVM hands `main` whatever you
   typed after the class name, as text. The name `args` is convention, not law.
7. **`System.out.println("Hello")`** - reach into the `System` class, take its
   standard output stream, print a line. §1.7 follows the whole path to your
   terminal.
8. **Braces and semicolons** - braces open and close scopes, semicolons end
   statements. Java has no significant-newline rule; the compiler never guesses
   where a statement ended.

The signature is a *contract*, not a suggestion. Rename `main`, drop `static`,
change `String[]` to `String` - and the compiler may be perfectly happy while
the JVM reports "Main method not found in class Main" at run time. Two
different checkers, two different failures, and §Practice makes you trigger
both on purpose.

## 1.5 One public class per file (the filename rule)

The rule: **a `public` class must live in a file named exactly after it.**

```
Main.java          ← contains: public class Main      ✓
Main.java          ← contains: public class App       ✗ compiler error
main.java          ← contains: public class Main      ✗ (on a case-sensitive filesystem)
```

The compiler is blunt about it:

```
error: class Main is public, should be declared in a file named Main.java
```

Why the rule exists: the compiler reads a file, finds the public class, and
needs to guarantee that when another file says `import Main`, the class it
finds really is the documented, public one. Matching names make `.class` files
recoverable - `Main.class` holds class `Main`, always.

Details worth knowing now:

- **Case matters.** Windows and macOS have case-insensitive filesystems, so
  `main.java` may work on your laptop and fail on Linux CI. Match case exactly
  and the problem never appears.
- **Only one public class per file.** You may have as many *non-public* classes
  in a file as you like - small helper classes without an access modifier are
  common in single-file examples. Only one may say `public`.
- **The reverse direction also holds:** the file name is implied by the public
  class, so renaming a class means renaming its file. Your editor will offer to
  do both; let it.

## 1.6 Packages, import, and the src/out layout

A package is Java's namespace and its folder at the same time. Declare one at
the top of the file (before everything except comments):

```java
package com.berycode.docs;      // this file belongs to com.berycode.docs

import java.util.List;          // use List as the short name
import java.time.LocalDate;     // ...and LocalDate as the short name

public class Main {
    // java.util.List<String> would also work - fully qualified, no import
}
```

Two things `import` does *not* do: it doesn't copy code (it's a name shortcut
for the compiler), and it isn't required for anything in `java.lang`
(`String`, `System`, `Math` are imported for you). `import java.util.*` is
legal - it imports every type in the package by short name - and style guides
argue about it forever.

The package declaration must line up with the directory the file sits in, and
that's where a sane project layout comes in:

```
project/
├── src/
│   └── com/berycode/docs/Main.java     ← you write this
└── out/                                ← generated; gitignore it
    └── com/berycode/docs/Main.class    ← javac -d puts it here
```

Compile and run with that layout:

```bash
javac -d out src/com/berycode/docs/Main.java   # -d says "mirror the package under out/"
java -cp out com.berycode.docs.Main            # class name, fully qualified
```

`-cp out` (short for `--classpath`) tells the JVM the *root* under which to
search for classes. The root is the folder above `com/`, not the package folder
itself - point it at `out`, not `out/com/berycode/docs`, and you get "Could not
find or load main class." The same rule is what makes third-party jars work
later: a jar is just a zip of this layout.

Without a `package` line you're in the *unnamed package*, which is fine for a
scratch `Main.java` and wrong for anything with more than one file.

## 1.7 static, System.out, and what lands in `args`

**What `static` means here.** An ordinary method belongs to an *instance*:
`new Main().greet()` needs a `Main` object to exist first. But somebody has to
start, and nothing exists yet - so `main` belongs to the class itself (`static`),
which the JVM can call directly with no object anywhere:

```
  instance method:   needs an object ──► new Main() ──► greet()
  static method:     needs only the class ──► Main.main(args)
```

That's the entire trick. It's also why `main` can't casually call your
non-static methods: they'd be running with no instance behind them, and the
compiler says so before you can get hurt.

**How `println` reaches your terminal.** Read the line as three hops:

```java
System.out.println("Hello");
// 1     2        3
// 1: System - a class in java.lang holding process-wide services
// 2: .out   - a static PrintStream field, wired to the process's stdout
// 3: println - writes the text plus a newline, and flushes
```

`System.out` is connected to the operating system's standard output stream -
the same pipe your shell gives every command. That's why Java output mixes with
shell output, and why `System.err` (standard error) is a *separate* stream you
can redirect apart:

```bash
java Main > out.txt 2> err.txt    # stdout to one file, stderr to another
```

**What `args` holds.** Everything after the class name arrives as strings:

```java
public class Main {
    public static void main(String[] args) {
        System.out.println("count = " + args.length);
        for (String a : args) {
            System.out.println("  arg: " + a);
        }
    }
}
// Output of: java Main alice 30
// count = 2
//   arg: alice
//   arg: 30
```

`30` in `args` is the *text* "30", not the number 30 - parsing it into a number
is your job, and the types that make that work are
[chapter 2](02-types-and-variables.md). With no arguments you get an empty
array, not `null` and not an error.

## 1.8 Compile once, run anywhere - and when Java becomes machine code

The compile-once story has two halves.

**Half one: your `.class` file is portable.** Ship the same bytecode to a
Windows box, a Linux server, and a Mac; each JVM runs it without recompiling.
This is why Java server deployments have the same artifact in every
environment, and why a library you download is a jar of `.class` files rather
than per-platform binaries.

**Half two: the JVM compiles *your* bytecode to machine code while it runs.**
A naive interpreter executing bytecode instructions one at a time would be slow,
so every modern JVM is a hybrid:

```
  method first called        method called thousands of times
        │                           │
        ▼                           ▼
   interpreter ──► gathers counters ──► JIT compiler emits machine code
   (slow, flexible)   ("hot" methods)   for THIS cpu, then runs that instead
                                                  │
                                          if an assumption breaks
                                                  ▼
                                          deoptimize, fall back to
                                          interpreting, re-profile
```

The JIT watches which methods and branches actually get used, then bets on
them: it compiles a method to native instructions assuming a call site always
sees the same type, for instance. If the bet stops paying off, the JVM throws
the native code away and goes back to interpreting. That's why benchmarks need
a warm-up period - early runs measure the interpreter, later runs measure the
compiled code.

So "Java is slow" and "Java is fast" are both true statements about different
moments: startup and cold code are interpreted, hot loops end up as machine
code competitive with C in steady state. The knobs (heap size, GC choice,
tiers) are [chapter 16](16-jvm-memory-and-performance.md); the point for now is
that the compile step happens *twice* - once by you with `javac`, once for you
by the JVM at runtime.

## 1.9 Reading a stack trace

When Java dies with an exception, it prints a **stack trace**: a record of
every method that was on the call stack at the moment things went wrong. Here's
a real one:

```java
public class Main {
    public static void main(String[] args) {
        int[] xs = {1, 2, 3};
        System.out.println(xs[5]);
    }
}
```

```
Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 5 out of bounds for length 3
	at Main.main(Main.java:4)
```

Read the parts:

```
Exception in thread "main"        ← which thread died (main, unless you made threads)
java.lang.ArrayIndexOutOfBoundsException   ← the exception CLASS - what went wrong
Index 5 out of bounds for length 3          ← the MESSAGE - the specific details
	at Main.main(Main.java:4)                ← one FRAME: class.method(file:line)
                                               the top frame is where it happened
```

- **The exception class names the failure.** `NullPointerException`,
  `NumberFormatException`, `ArrayIndexOutOfBoundsException` - the class *is* the
  diagnosis, and the hierarchy behind it is [chapter 9](09-exceptions-and-error-handling.md).
- **Frames read top-down for blame, bottom-up for history.** The first `at` is
  where the exception was thrown. Each frame below it is who called that, so the
  bottom frames are your `main` and the top frames are deep library code. When
  you're debugging your own code, you're looking for the *highest* frame that's
  in a file you wrote.
- **`Caused by:` chains the real story.** Frameworks wrap failures, so the
  exception you saw may be a shell around the one you care about. Follow the
  chain to the last `Caused by:` - that's usually the actual bug.
- **`... 3 more` is bookkeeping**, not an error: identical frames shared with a
  previous trace were omitted to save space.
- **`File.java:4` is real and useful.** `javac` embeds line numbers in bytecode;
  that's how a runtime failure points at a source line. Strip them (some build
  tools do) and debugging gets measurably harder.

Practice reading traces by *causing* them: array index out of range, dividing an
int by zero, calling a method on `null`. Three exceptions, three shapes, one
skill.

## Where this shows up in real projects

1. **CI builds** - the pipeline runs `javac` (or Maven/Gradle wrapping it) on
   Linux and produces the same jar your laptop did; bytecode portability is why
   one artifact deploys everywhere.
2. **"Works on my machine" bugs** - almost always the *other* half of this
   chapter: case-sensitive filenames, package paths that don't match folders, or
   a `PATH` with a different JDK than the IDE uses.
3. **Dependency hell and classpath errors** - "Could not find or load main
   class" and `NoClassDefFoundError` are §1.6's `-cp` rule failing, every time.
4. **Reading production logs** - the first thing anyone pastes in an incident
   channel is a stack trace, and knowing to jump to the top `at` line and the
   last `Caused by:` is worth ten minutes of scrolling.
5. **Startup-time performance work** - interpreting vs. JIT-compiled code is
   why a service is slow for its first thirty seconds and fine after; knowing
   the model stops you "optimizing" the wrong half.
6. **Code review of entry points** - `static` misuse, args parsed with a
   missing check, `System.out` where a logger belongs: all §1.7 decisions.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `class Main is public, should be declared in a file named Main.java` | Public class name and filename must match exactly, case included | Rename the file (or the class) so they agree |
| `Could not find or load main class Main` | Running from the wrong directory, passing `Main.class`, or `-cp` pointing at the package folder instead of its root | `cd` to where the package root is; use `java Main` (class name, no extension) with `-cp out` |
| `Main method not found in class Main` | `main` isn't `public static void main(String[])` - the compiler may still accept your file | Restore the exact signature from §1.4 |
| `javac: command not found` (but `java` works) | A JRE-only install, or the JDK's `bin` isn't on `PATH` | Install a full JDK and put its `bin` directory on `PATH` |
| `non-static method cannot be referenced from a static context` | `main` tried to call an instance method with no object around | Create an instance (`new Main().method()`), or make the method `static` - the real fix is in chapter 6 |
| Works on Windows, fails on Linux CI | Case-insensitive local filesystem hid a filename/class mismatch | Match case exactly; keep the package path mirroring folders |
| Package declared but the class still isn't found | `-cp` points into the package instead of above it | Point `-cp` at the root that *contains* the first package folder |
| Compiled, ran, but nothing printed | You're running an old `.class`, or output went to a redirected file | Re-run `javac -d out ...`, confirm which `out/` the run reads |
| Stack trace floods the console and the real cause is buried | The first exception is a wrapper around the real one | Scroll to the last `Caused by:` and start there |

## Practice

Set up a scratch directory with one `Main.java` in it. Then work through these:

1. Write the Hello program from §1.4, run `javac Main.java`, then `java Main`.
   **Observe:** a `Main.class` file appears next to your source, and running
   prints `Hello` - two commands, two artifacts, one program.
2. Rename `main` to `run` and recompile. **Observe:** `javac` succeeds without a
   single complaint, and `java Main` fails at run time with `Main method not
   found` - the compiler doesn't check entry points, the JVM does.
3. Rename `Main.java` to `Program.java` while keeping `public class Main`.
   **Observe:** `javac` refuses with the "should be declared in a file named
   Main.java" error from §1.5. Rename it back and make the compiler happy.
4. Run `java Main.java` instead of compiling first. **Observe:** it runs and
   leaves no `.class` behind - the single-file launcher compiles in memory.
5. Run `java Main alice bob 42`, then change the program to print `args.length`
   and each arg. **Observe:** `count = 3` and three lines - all text, `42`
   included, until you parse it yourself.
6. Add `int[] xs = {1}; System.out.println(xs[7]);` and run it. **Observe:** the
   stack trace from §1.9 - one `at` frame, pointing at the exact line you broke.
   Then throw a `NullPointerException` on purpose and compare the two headers.
7. Redirect the streams: `java Main > out.txt 2> err.txt` with a program that
   writes to both `System.out` and `System.err`. **Observe:** the files split
   the streams - stdout and stderr are genuinely separate channels.

That loop - edit, `javac`, `java`, read the error - is the entire feedback cycle
of the language. Every chapter after this one runs inside it.

## Questions

1. In one sentence: what does `javac` produce, and what does the `java` command
   do with it?
2. What's the difference between the JDK, the JRE, and the JVM, and which one do
   you install today?
3. Why does bytecode exist instead of compiling straight to machine code?
4. Give the exact signature of the entry point, and say what each of `public`,
   `static`, and `void` contributes to it.
5. What is the filename rule for a public class, and what error do you get when
   you break it?
6. What does `import` actually do, and what does `-cp out` tell the JVM?
7. Why does `main` have to be `static`?
8. When you read a stack trace, which frame do you look at first if you wrote
   the code, and what does `Caused by:` mean?

## Answers

1. `javac` reads your `.java` source, type-checks it, and emits **bytecode** in
   a `.class` file. `java Main` starts a JVM, loads that bytecode, and calls
   `main` - interpreting it and letting the JIT compile hot code to machine
   code along the way.

2. **JVM** executes bytecode; **JRE** is the JVM plus the standard libraries
   (run programs); **JDK** is the JRE plus `javac` and the dev tools (write
   programs). You install a JDK - since Java 11 the JRE is no longer a separate
   download.

3. Because machine code is specific to one CPU, while bytecode targets the
   JVM's abstract machine. One `.class` file then runs on every platform that
   has a JVM, and the per-platform work lives in the JVM instead of in your
   program:

   ```
   Main.class (x86 server) ─┐
   Main.class (M1 laptop)  ─┼─► same bytes, different JVMs, same behavior
   Main.class (ARM phone)  ─┘
   ```

4. `public static void main(String[] args)`. `public` lets the JVM reach it
   from outside the package; `static` lets it run without an instance; `void`
   says it returns nothing; `String[] args` receives the command-line
   arguments as text.

5. A `public` class must be in a file named exactly `ClassName.java`, case
   included. Break it and `javac` says: `class Main is public, should be
   declared in a file named Main.java`.

6. `import` is a name shortcut - it lets you write `List` instead of
   `java.util.List`; it copies no code and is never required for `java.lang`.
   `-cp out` sets the classpath root: the directory under which the JVM should
   search for package folders like `com/berycode/docs/`.

7. There's no object yet when the JVM starts. `static` binds the method to the
   class itself, so the JVM can call `main` directly instead of constructing a
   `Main` first - and anything non-static inside would have no instance to run
   on, which is exactly the error you get when you try.

8. The **topmost `at` frame in a file you wrote** - it's where the exception
   was thrown, and the frames below it show how execution got there. `Caused by:`
   starts a chain when an exception was wrapped inside another one; the last
   link in that chain is usually the real failure:

   ```java
   int[] xs = {1};
   System.out.println(xs[9]);
   // Output: Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException:
   //         Index 9 out of bounds for length 1
   //         at Main.main(Main.java:4)
   ```

## What you know now

- Why Java compiles to bytecode instead of machine code, and how one `.class`
  file runs on any platform with a JVM.
- The JDK/JRE/JVM nesting, and which one you actually install.
- The two-command pipeline (`javac` then `java`), why one takes a filename and
  the other a class name, and the single-file shortcut for experiments.
- Every keyword in `public static void main(String[] args)`, and why the
  signature is a contract with the JVM rather than a style choice.
- The filename rule for public classes, package-to-folder mirroring, and the
  `src/` + `out/` layout with `-cp`.
- How `System.out.println` gets from your code to the terminal, what `static`
  buys the entry point, and what really lands in `args`.
- The two halves of "compile once, run anywhere" - plus the JIT, which
  compiles your bytecode to machine code at runtime.
- How to read a stack trace: exception class, message, frames, `Caused by:`.

Next: [Types and variables](02-types-and-variables.md) - the eight primitives,
the reference types, and the rules that decide what `1 + 2.0` even means.
