---
layout: default
title: Control flow
parent: Java
nav_order: 4
---

# Control flow

Three questions decide what a program does next: which branch runs, how many
times a block repeats, and which arm of a multi-way choice matches a value.
Java answers them with `if`/`else`, four loop forms, and two different
`switch` syntaxes - strict exactly where being strict catches bugs (a
condition must be a `boolean`, a variable must be provably assigned before
it is read, a `switch` expression must be exhaustive), and loose about one
thing that bites everyone once: the classic `switch` runs into the next
case when you forget `break`.

This chapter covers both `switch` syntaxes, the four loops and when each
is the right tool, `break`/`continue` with labels, and the
definite-assignment analysis behind `variable x might not have been
initialized`. Every snippet runs as written on a JDK 17 or newer; broken
lines carry javac's exact error beside them. Conditions and ternaries came
from [chapter 03](03-operators-and-expressions.md) - this is where they
become statements.

## 4.1 `if` / `else if` / `else`: a condition is a `boolean`

`if` takes an expression of type `boolean`. Not an `int`, not a reference,
not "anything that is not zero". Java has no truthiness rule, and that is
a deliberate trade. In C, `if (x)` silently means `x != 0`, so the typo
`if (x = 5)` compiles, assigns, and runs the branch every time. In Java
that line is a compile error. You pay with `if (n != 0)` and you stop
shipping always-true branches.

```java
public class Main {
    public static void main(String[] args) {
        int score = 87;
        String grade;
        if (score >= 90) {
            grade = "A";
        } else if (score >= 80) {
            grade = "B";
        } else if (score >= 70) {
            grade = "C";
        } else {
            grade = "F";
        }
        System.out.println(score + " -> " + grade);   // Output: 87 -> B

        int x = 0;
        // if (x = 5) { }        // error: incompatible types:
                                //        int cannot be converted to boolean
        // if (x) { }            // error: incompatible types:
                                //        int cannot be converted to boolean
        // if (x != 0) { }       // the only form Java takes
        System.out.println(x);                        // Output: 0
    }
}
```

Both commented lines report `int cannot be converted to boolean`: javac
cannot tell an assignment typo from a comparison, so it refuses both -
one compile error instead of a branch that quietly fires every pass. The
`else if` chain is nested `if`s in disguise: the first condition that
wins ends the search, so order matters - cheap, common tests first,
branches mutually exclusive.

A `Boolean` *object* in a condition unboxes to `boolean` at the last
moment. That compiles - and unboxing a `null` box throws. And `==` on two
`Boolean` references asks the identity question from §3.3, not the value
question:

```java
public class Main {
    public static void main(String[] args) {
        Boolean flag = Boolean.valueOf(true);
        if (flag) {                     // compiles: flag unboxes to boolean
            System.out.println("condition ran");   // Output: condition ran
        }

        Boolean a = Boolean.valueOf(true);
        Boolean b = new Boolean(true);  // deprecated since 9, still legal
        System.out.println(a == b);     // Output: false  (two different objects)
        System.out.println(a.equals(b)); // Output: true

        Boolean maybe = null;
        try {
            if (maybe == true) {        // unboxes a null box at runtime
                System.out.println("never");
            }
        } catch (NullPointerException e) {
            System.out.println("NPE");  // Output: NPE
        }
    }
}
```

`Boolean.valueOf` hands back the cached `TRUE`, so `a == b` is false only
because the deprecated constructor made a second object - a pattern you
will meet in old code. The cache hides the identity trap for `Boolean`
(it does not for `Integer` beyond 127, §3.3). Keep conditions on
primitives and null-check boxed values.

## 4.2 The dangling `else`, and the braces-always rule

Java binds `else` to the **nearest unmatched `if`** - always, regardless
of indentation. There is no `end if`; braces are the only grouping
construct. An `else` two lines down can belong to an `if` four lines up,
and your indentation is lying to you:

```java
public class Main {
    public static void main(String[] args) {
        boolean admin = false;
        int orders = 5;

        if (admin)
            if (orders > 3) System.out.println("big admin order");
        else System.out.println("normal user");   // binds to the INNER if
        System.out.println("braceless done");     // Output: braceless done
                                                  //          (nothing else above it)

        if (admin) {
            if (orders > 3) System.out.println("big admin order");
        } else {
            System.out.println("normal user");
        }
        System.out.println("braced done");        // Output: normal user
                                                  //          braced done
    }
}
```

In the braceless version the `else` belongs to `if (orders > 3)`, not to
`if (admin)`. With `admin` false the outer `if` skips both statements, so
neither message prints - the one you wrote for "not an admin" never
appears. With braces the intent is explicit and the right line prints.

That is why braces-always is not a style preference: adding a line to a
one-statement body must not silently change which branch it belongs to.

## 4.3 The classic `switch`: grouping, fall-through, `break`

`switch` compares one value against constant labels - `int`, `char`, `long`
and `String` literals (Java 7+ for strings) and enum constants. Labels must
be constants: `case i:` where `i` is a variable does not compile, because
the label set is fixed at compile time. The selector must not be `null`
either: `switch (nullString)` throws `NullPointerException` at
`String.hashCode()` before any label is tried.

Stacking labels above one body is the point of the old syntax:

```java
public class Main {
    public static void main(String[] args) {
        int day = 2;
        switch (day) {
            case 1:
            case 2:
            case 3:
            case 4:
            case 5:
                System.out.println("weekday");
                break;
            case 6:
            case 7:
                System.out.println("weekend");
                break;
            default:
                System.out.println("bad day");
        }
        System.out.println("done");          // Output: weekday
                                             //          done

        int n = 1;
        String out = "";
        switch (n) {
            case 1:
                out += "one ";
                // no break here - execution drops into case 2
            case 2:
                out += "two";
        }
        System.out.println(out);             // Output: one two
    }
}
```

Falling from one *label* into a shared body is the feature: `case 1:`
through `case 5:` all mean "weekday". Falling out of one *body* into the
next is the bug: with no `break`, `case 1` prints `one ` and then executes
`case 2`'s code too, which is how `one two` appears for the input `1`.
Nothing warns you - the wrong arm runs and the program continues. This is
the most common control-flow bug in Java reviews, and it is why the
expression form exists.

Three rules for the statement form: `break` leaves the `switch`, not the
loop; `continue` inside a `switch` continues the **enclosing loop**
(§4.7); and `default` should be present whenever new input can arrive,
because a `switch` statement may match nothing and fall out the bottom.

## 4.4 The `switch` expression: `->`, `yield`, and exhaustiveness

Java 14 took switch expressions out of preview, and they changed the
contract: each arm produces a value, arms never fall through, and the
compiler proves every input is handled. The rest of that modern surface -
preview history, records, pattern matching - is
[chapter 14](14-modern-java-features.md).

```java
public class Main {
    enum Level { LOW, MEDIUM, HIGH }

    public static void main(String[] args) {
        Level level = Level.MEDIUM;
        String text = switch (level) {
            case LOW -> "quiet";            // arrow arm: no break, no fall-through
            case MEDIUM -> "normal";
            case HIGH -> "loud";
        };
        System.out.println(text);           // Output: normal

        int n = 8;
        String kind = switch (n % 2) {
            case 0 -> {
                System.out.println("checking even");
                yield "even";               // a block arm yields a value
            }
            case 1 -> "odd";
            default -> "?";
        };
        System.out.println(kind);           // Output: checking even
                                            //          even

        String cmd = "jump";
        int len = switch (cmd) {
            case "jump", "hop" -> 4;        // several labels per arm
            case "wait" -> 0;
            default -> -1;                  // strings cannot be proven exhaustive
        };
        System.out.println(len);            // Output: 4

        // int v = switch (level) { case LOW -> 1; case MEDIUM -> 2; };
        // error: the switch expression does not cover all possible input values
        // int w = switch (n) { case 0 -> { break; } default -> 1; };
        // error: attempt to break out of a switch expression
        // int q = switch (n) { case 0 -> { continue; } default -> 1; };
        // error: attempt to continue out of a switch expression
    }
}
```

Four things to internalize:

- **Arrow arms never fall through**, so there is no `break` to forget and
  no shared body - `case 1, 2 -> ...` is how labels group now.
- **`yield` is not `break`.** A block arm produces its value with
  `yield "even";`; a bare expression inside the block would be an
  expression statement (§3.9) and does not count.
- **Exhaustive means the compiler can name every remaining input.** An enum
  selector must cover all constants or carry a `default`; delete one and
  javac says `the switch expression does not cover all possible input
  values`. The check exists because the expression must yield a value on
  every path - a missing case would leave a variable uninitialized (§4.9).
  `String` and `int` selectors can never be enumerated, so they always
  need `default`.
- **`break` and `continue` are rejected inside an expression** - `attempt
  to break out of a switch expression`, `attempt to continue out of a
  switch expression` - even when the `continue` would target an enclosing
  loop. So `continue` means "keep looping" in a statement and "compile
  error" in an expression: same keyword, two syntaxes.

Arrow labels work in statement `switch`es too. Switching on a `boolean` is
rejected on Java 17 - use `if`/`else` for that.

## 4.5 Four loops, four jobs

```java
public class Main {
    public static void main(String[] args) {
        int[] squares = {1, 4, 9, 16};

        for (int i = 0; i < squares.length; i++) {   // index needed
            System.out.print(squares[i] + " ");
        }
        System.out.println();          // Output: 1 4 9 16

        for (int s : squares) {        // values only, read-only walk
            System.out.print(s + " ");
        }
        System.out.println();          // Output: 1 4 9 16

        int remaining = 3;             // condition unknown until it runs
        while (remaining > 0) {
            remaining--;
        }
        System.out.println(remaining); // Output: 0

        int attempt = 0;
        do {                           // body runs at least once
            attempt++;
        } while (attempt < 0);         // condition false from the start
        System.out.println(attempt);   // Output: 1
    }
}
```

Pick by the question the loop answers:

- **`for (init; cond; update)`** - "do this N times, or at index i".
  Known count, an index you need, or a counter that must stay visible in
  one line where a reviewer can check the off-by-one.
- **`for (T x : collection)`** - "walk these values". No index, no
  off-by-one, nothing to update. Read-only: assigning to `x` changes a
  local copy (§4.6).
- **`while (cond)`** - "keep going while this holds". The condition is
  unknown before the first pass: reading input, waiting for a file, polling
  a queue. It may be false immediately, so zero iterations must be legal.
- **`do { ... } while (cond)`** - "run once, then decide". Menus, prompts,
  retry-once logic. The body always executes: `do { i++; } while (false);`
  still leaves `i` at `1`. If zero iterations have to be possible, this is
  the wrong loop.

## 4.6 Loop variables: scope, the index that lies, and mutation

The variable declared in a `for` header belongs to the loop and dies with
it:

```java
public class Main {
    public static void main(String[] args) {
        for (int i = 0; i < 2; i++) { }
        // System.out.println(i);   // error: cannot find symbol
                                   //   symbol: variable i

        int[] nums = {1, 2, 3};
        for (int n : nums) {
            n = n * 10;             // assigns the local copy only
        }
        System.out.println(java.util.Arrays.toString(nums));  // Output: [1, 2, 3]

        String[] names = {"ann", "bob", "cy"};
        int idx = 0;
        for (String name : names) {
            if (name.equals("bob")) continue;   // skips the increment below
            System.out.println(name + " is #" + idx);
            idx++;
        }
        System.out.println("counter ended at " + idx);
        // Output: ann is #0
        //         cy is #1
        //         counter ended at 2
    }
}
```

Two lies in one block. `n = n * 10` writes a copy, so the array never
changes - there is no way to write back through a for-each variable, by
design. And the counter printed `cy is #1` while `cy` sits at real index
2: `continue` skipped `idx++`, so every later number is wrong. If you need
the index, use a classic `for`.

Worse is mutating the collection you are walking:

```java
public class Main {
    public static void main(String[] args) {
        java.util.List<String> list = new java.util.ArrayList<>(
                java.util.List.of("a", "b", "c"));
        try {
            for (String s : list) {
                System.out.print(s);
                if (s.equals("b")) list.remove(s);
            }
            System.out.println(" | quiet exit, list=" + list);
        } catch (java.util.ConcurrentModificationException e) {
            System.out.println(" | ConcurrentModificationException");
        }
        // Output: ab | quiet exit, list=[a, c]

        java.util.List<String> l2 = new java.util.ArrayList<>(
                java.util.List.of("a", "b", "c"));
        try {
            for (String s : l2) {
                if (s.equals("c")) l2.remove(s);
            }
            System.out.println("no exception, list=" + l2);
        } catch (java.util.ConcurrentModificationException e) {
            System.out.println("remove-last: " + e.getClass().getSimpleName());
        }
        // Output: remove-last: ConcurrentModificationException

        java.util.List<String> l3 = new java.util.ArrayList<>(
                java.util.List.of("a", "b", "c"));
        java.util.Iterator<String> it = l3.iterator();
        while (it.hasNext()) {
            if (it.next().equals("b")) it.remove();
        }
        System.out.println(l3);         // Output: [a, c]
    }
}
```

Both broken attempts share a root cause and differ in symptom.
`ArrayList`'s iterator remembers a `modCount` and re-checks it on every
`next()`. Removing the **middle** element shrinks the list so the cursor
meets the new size: `hasNext()` turns false, iteration ends early, `c` is
never visited, no exception - a silent truncation. Removing the **last**
element leaves the cursor ahead of the size, and the next `next()` runs
the check: `ConcurrentModificationException`. Neither outcome is what the
code says.

The sanctioned tool is the iterator's own `remove()` in a `while` loop; for
one-shot filtering, `list.removeIf(s -> s.equals("b"))` does the job in one
line. Iterators, `Iterable`, and when `modCount` fires are covered in
[chapter 10](10-collections-and-generics.md).

## 4.7 `break`, `continue`, and labels

`break` ends the innermost enclosing loop *or* `switch` - nothing more. In
nested loops that is rarely the whole story, so Java takes labels: a label
names a statement, `break label` exits that whole statement, and
`continue label` jumps to the next iteration of the labeled loop.

```java
public class Main {
    public static void main(String[] args) {
        int visited = 0;
        for (int k = 0; k < 4; k++) {
            switch (k) {
                case 0:
                    continue;          // continues the FOR loop, not the switch
                case 1:
                    visited += 10;
                    break;             // leaves the switch; the loop carries on
                default:
                    visited++;
            }
        }
        System.out.println(visited);   // Output: 12

        outer:
        for (int i = 0; i < 3; i++) {
            for (int j = 0; j < 3; j++) {
                if (j == 1) break;             // inner loop only
                if (i == 2) break outer;       // both loops, before printing
                System.out.println(i + "," + j);
            }
        }
        System.out.println("--");      // Output: 0,0
                                       //          1,0
                                       //          --

        scan:
        for (int i = 0; i < 3; i++) {
            for (int j = 0; j < 3; j++) {
                if (j == 1) continue scan;     // skip the rest of this row
                System.out.println("c " + i + "," + j);
            }
        }
        System.out.println("--");      // Output: c 0,0
                                       //          c 1,0
                                       //          c 2,0
                                       //          --

        String found = null;
        search:
        for (int i = 0; i < 3; i++) {
            for (int j = 0; j < 3; j++) {
                if (i == 1 && j == 1) {
                    found = i + ":" + j;
                    break search;      // leave both loops with the answer
                }
            }
        }
        System.out.println(found);     // Output: 1:1
    }
}
```

Read the first loop carefully: plain `break` exits only the inner loop, so
`j == 1` ends that row; at `i == 2` the labeled `break outer` fires before
anything prints, ending both loops. The labeled `search` is the everyday
pattern - nested loops scanning for a hit, one `break search` from any
depth, no flag variable to forget to check.

Labels are scoped to their statement: once `outer:` has finished the name
is gone, and reusing it later gives `error: undefined label: outer`. And
§4.4's asymmetry again: `continue` inside a classic `switch` continues the
enclosing loop (the `12` above), inside a `switch` expression it does not
compile at all.

## 4.8 Infinite loops, and the idioms that end them

Some loops have no condition at the top - the exit is discovered inside
the body:

```java
public class Main {
    public static void main(String[] args) {
        int n = 0;
        while (true) {                  // exit lives in the body
            n++;
            if (n == 3) break;
        }
        System.out.println(n);          // Output: 3

        int m = 0;
        for (;;) {                      // the JLS spelling - condition omitted
            m++;
            if (m > 2) break;
        }
        System.out.println(m);          // Output: 3

        java.util.Scanner sc = new java.util.Scanner("5 0 7 -1");
        int total = 0;
        while (sc.hasNextInt()) {       // sentinel: keep reading until it stops
            int v = sc.nextInt();
            if (v < 0) break;           // negative value ends the run early
            total += v;
        }
        System.out.println(total);      // Output: 12
    }
}
```

`while (true)` and `for (;;)` are the same loop; `for (;;)` is the form the
language spec itself uses, `while (true)` the one everyone reads without a
second thought. Pick either. What matters is that the exit is visible: a
`break`, a `return`, or an exception. A loop with no reachable exit hangs
the thread, and a loop whose update line was deleted spins the CPU -
keeping the counter in a `for` header is one way the language helps.

- **Sentinel condition on top** - `while (it.hasNext())`,
  `while ((line = reader.readLine()) != null)`. The assignment needs
  parentheses: without them `line = reader.readLine() != null` parses as
  `line = (reader.readLine() != null)` and fails to compile.
- **Guard first, body second** - `while` when zero iterations must be
  legal, `do-while` when the body must run once (§4.5).

## 4.9 Definite assignment: why `int x;` stays empty

A local variable starts as an uninitialized slot - no default value, not
`0`, not `false` - and javac's **definite-assignment analysis** proves,
along every path through the code, that a variable was assigned before it
is read. The analysis runs at compile time and costs nothing at runtime,
which is why `variable x might not have been initialized` shows up on
lines that "obviously" always run:

```java
public class Main {
    public static void main(String[] args) {
        boolean cond = args.length > 0;   // non-constant: the compiler cannot guess

        int y;
        if (cond) y = 1; else y = 2;      // both paths assign
        System.out.println(y);            // Output: 2   (no arguments)

        // int x;
        // if (cond) x = 1;
        // System.out.println(x);         // error: variable x might not have
                                          //        been initialized
        // int t;
        // int r = cond ? (t = 1) : 0;    // the false path never assigns t
        // System.out.println(t);         // error: variable t might not have
                                          //        been initialized
        final int f;
        if (cond) f = 1; else f = 2;      // blank final: once per path
        System.out.println(f);            // Output: 2   (no arguments)

        // final int g;
        // if (cond) g = 1;
        // g = 2;                         // error: variable g might already
                                          //        have been assigned
    }
}
```

The analysis is **path-based**, not line-based. `if (cond) x = 1;` leaves
the false path empty, so the read after it is not provable - the fix is an
`else`, or an initializer at declaration. The ternary does not qualify
either: in `cond ? (t = 1) : 0` the assignment happens on one path only,
and the other path reaches the read with `t` untouched. A ternary produces
a *value*; it does not convince the analysis that every path stored
something. (`cond ? x = 1 : x = 2;` as a statement does not even parse:
it reads as `(cond ? x = 1 : x) = 2` - the §3.6 precedence trap, reported
as `required: variable, found: value`.)

Blank `final` locals add one rule: they may be assigned later, but
**exactly once**, and only while still unassigned. `if (cond) f = 1; else
f = 2;` is legal because each path assigns once; assigning `g = 2` after a
conditional `g = 1` is rejected with `variable g might already have been
assigned`, because on the true path that is a second write.

Why so strict: an uninitialized read in other languages hands you whatever
the previous method left in that slot - stale data, sometimes someone
else's data - while zero-filling locals would hide the bug behind a
plausible `0`. Java moves the whole class of bug to compile time. Fields
and array slots *are* zero-filled (§5.2): storage with a defined lifetime,
which the JVM fills for safety.

## Where this shows up in real projects

1. **Validation chains** - `if (name != null && !name.isBlank())` guards,
   then `else if` branches per rejected case: the short-circuit guards
   from §3.4 deciding which error message a user sees.
2. **Command and event dispatch** - `switch (command)` over strings or
   enums in CLI tools, routers, and state machines. Old codebases still
   carry the statement form with missing `break`s; new code takes the
   expression form and gets exhaustiveness checked.
3. **Parsing loops** - `while (sc.hasNextInt())`, `while ((line =
   reader.readLine()) != null)`, `do { readPrompt(); } while (!valid);`:
   every scanner, log importer, and REPL prompt in existence.
4. **Nested search** - a cell, a record, or a pair in a grid: a labeled
   `break search` from two levels deep instead of three flag variables.
5. **Cleaning collections** - removing expired entries while iterating is
   `Iterator.remove()` in a `while` loop or a single `removeIf`; the
   for-each version shows up in bug reports as a
   `ConcurrentModificationException` or a list that quietly kept half its
   elements.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `if (x = 5)` gives `incompatible types: int cannot be converted to boolean` | The condition must be a `boolean`; Java has no truthiness | `if (x == 5)`; write `if (x != 0)` for the numeric check |
| The `else` belongs to the wrong `if` | `else` binds to the nearest unmatched `if` regardless of indentation | Braces on every branch, every time |
| One `case` runs several arms' code | The classic `switch` falls through when a body has no `break` | `break` after every body, or arrow arms (`->`) that never fall through |
| `do { ... } while (false)` still runs once | `do-while` tests the condition *after* the body | Use `while` when zero iterations must be legal |
| The index printed beside each element drifts | An external counter in a `for-each` skipped its `idx++` when a `continue` fired | Keep the index in a classic `for` header |
| Removing items during `for-each` throws `ConcurrentModificationException` - or silently stops early | The iterator re-checks `modCount` in `next()`; shrinking the list can make the cursor meet the size | `while (it.hasNext()) { if (it.next().ok()) it.remove(); }`, or `removeIf` |
| `break` inside nested loops exits only the inner loop | `break` targets the innermost enclosing loop or `switch` | Label the outer statement and write `break outer;` |
| `continue` in a `switch` behaves differently in the two syntaxes | In a statement it continues the enclosing loop; in a `switch` expression javac rejects it: `attempt to continue out of a switch expression` | Keep loop control outside the expression, or use `yield` for the arm's value |
| `variable x might not have been initialized` on a line that "always runs" | Definite assignment is path-based; an `if` without `else` leaves the other path empty | Assign in both branches, or initialize at declaration |
| `if (maybe)` throws `NullPointerException` on a `Boolean` | The condition unboxes `Boolean` to `boolean`; a `null` box has nothing to unbox | Null-check first, or keep the condition on a primitive `boolean` |

## Practice

Work these in one `Main.java`, breaking each on purpose before fixing it.

1. Truthiness gauntlet: compile `int x = 0; if (x = 5) { }`, then
   `if (x) { }`, then `Boolean b = null; if (b == true) { }` and run it.
   **Observe:** both `int` forms die with `int cannot be converted to
   boolean`; the boxed form compiles, then throws
   `NullPointerException` when it unboxes.
2. Dangling else: reproduce §4.2, then flip to `admin = true, orders = 1`.
   **Observe:** the braceless version prints `normal user` anyway - the
   `else` answers the inner `if`, not the outer one.
3. Fall-through lab: take the weekday `switch` from §4.3 and delete the
   `break` under `weekday`; run days 1 through 7. **Observe:** every
   weekday prints `weekday` *and* `weekend`, and nothing hints at a
   missing `break`.
4. Convert and exhaust: rewrite that `switch` as a `switch` expression
   with arrow arms, delete one case, read the error, add `default`.
   **Observe:** javac says `the switch expression does not cover all
   possible input values`; once exhaustive, the arrows need no `break`.
5. Mutation while iterating: reproduce both broken attempts from §4.6 -
   remove the middle element, then the last - then use `Iterator.remove()`.
   **Observe:** the middle removal exits quietly and skips the tail, the
   last throws `ConcurrentModificationException`, the iterator version
   prints `[a, c]` cleanly.
6. Definite assignment: enable the commented lines of §4.9 one at a time,
   then add `cond ? x = 1 : x = 2;` as a statement. **Observe:** each
   version fails at compile time with its own message, and the fixes
   change nothing at runtime.

## Questions

1. Why does `if (x = 5)` fail to compile while `if (x == 5)` works, and
   what error does javac print for `if (x)` on an `int`? Why did Java
   choose this over C's truthiness rule?
2. What does "dangling else" mean, which `if` does an `else` attach to, and
   why is braces-always a correctness rule rather than a matter of taste?
3. In a classic `switch`, what is the difference between falling from
   stacked labels (`case 1: case 2:`) into a shared body and falling out of
   one body into the next? What causes each, and what fixes the second?
4. Give three differences between the classic `switch` statement and the
   `switch` expression, covering fall-through, `break`/`continue`, and what
   "exhaustive" means for an enum selector versus a `String` selector.
5. Match each job to a loop form: walking an array with its index, walking
   a collection's values only, reading input until a sentinel, and showing
   a menu prompt at least once even when input is invalid. Why is
   `do-while` wrong for the first three?
6. Why does `for (String s : list) { if (test) list.remove(s); }`
   misbehave - sometimes with `ConcurrentModificationException`, sometimes
   with no exception at all? What is the correct tool?
7. `int x; if (cond) x = 1; System.out.println(x);` does not compile, and
   neither does `int r = cond ? (x = 1) : 0;` followed by a read of `x`.
   Explain the definite-assignment rule behind both, why a ternary does
   not qualify, and how a blank `final int` local can still be assigned
   legally.

## Answers

1. **Because a condition must be `boolean`, and `=` is assignment.**
   `if (x = 5)` parses as "assign 5 to `x`, then use the result" - an
   `int` - so javac reports `incompatible types: int cannot be converted
   to boolean`, the same error `if (x)` gets. C would accept both and run
   the branch unconditionally; Java turns the typo into a compile error
   and makes you write `if (x == 5)` or `if (x != 0)`.
2. **It means an `else` hanging off an `if` you did not intend.** Java
   binds `else` to the nearest unmatched `if`, ignoring indentation -
   there is no `end if`, so braces are the only grouping syntax. In §4.2
   the `else` belongs to `if (orders > 3)`, so with `admin` false neither
   message prints. Braces survive edits: adding a line cannot change
   which `if` an `else` belongs to, and the empty-body typo `if (cond);`
   stays visible.
3. **Stacked labels share a body; a missing `break` shares two bodies.**
   `case 1: case 2:` above one `println` is deliberate - several inputs
   mean the same thing. Falling out of a body happens when its statements
   have no `break`: execution continues into the next case's code, so
   input `1` prints `one two`. Fix with a `break` at the end of every body
   (or arrow arms, which cannot fall through).
4. **(a) Fall-through:** the statement form runs into the next body unless
   a `break` stops it; arrow arms never fall through. **(b)
   `break`/`continue`:** in a statement, `break` leaves the `switch` and
   `continue` continues the enclosing loop; in an expression both are
   rejected (`attempt to break/continue out of a switch expression`) and
   `yield` produces the value instead. **(c) Exhaustive:** an expression
   must yield a value on every path, so an enum selector needs all
   constants or a `default`, while `String` and `int` selectors always
   need `default`.
5. **Index needed → classic `for`; values only → for-each; unknown
   condition → `while`; must run at least once → `do-while`.** The index
   lives in the `for` header, where the compiler keeps it honest; a
   for-each has no index to lie about; a sentinel loop cannot know its
   count before reading. `do-while` tests after the body, so it always
   executes at least once - correct for a menu, wrong wherever zero
   iterations must be possible.
6. **Because the iterator re-checks a modification counter on every
   `next()`.** Removing the middle element shrinks the list so the cursor
   meets the size: iteration ends early, no exception, the tail silently
   skipped. Removing the last leaves the cursor ahead of the size, so the
   next `next()` throws `ConcurrentModificationException`. Fix: the
   iterator's own `remove()` in a `while (it.hasNext())` loop, or
   `removeIf` for a one-shot filter.
7. **Definite assignment is path-based:** every path reaching a read must
   have assigned the variable. `if (cond) x = 1;` leaves the false path
   empty, so the read is not provable - add an `else` or initialize at the
   declaration. The ternary does not qualify because it only *produces a
   value*: in `cond ? (x = 1) : 0` one path never assigns. A blank
   `final int` may be assigned later than declaration, but exactly once
   while still unassigned: `if (cond) f = 1; else f = 2;` passes, a second
   write fails with `variable g might already have been assigned`.

## What you know now

- `if`/`else if`/`else` conditions are `boolean` only: no truthiness, so
  `if (x = 5)` and `if (x)` on an `int` are compile errors by design.
- `else` binds to the nearest unmatched `if`; braces on every branch keep
  that unambiguous across edits.
- The classic `switch`: stacked labels share a body, a missing `break`
  runs the next arm's code, `continue` leaves the enclosing loop, `default`
  is expected, a `null` selector throws before any label is tried.
- The `switch` expression: arrow arms never fall through, block arms use
  `yield`, enum selectors must be exhaustive, and `break`/`continue` are
  rejected inside it.
- The four loops and their jobs - `for` for counted work, `for-each` for
  read-only walks, `while` for conditions you wait on, `do-while` for
  bodies that must run once.
- Loop variables die with their loop, for-each hands you a copy, a
  hand-kept index drifts as soon as a `continue` skips it, and mutating
  the collection fails either as silent truncation or as
  `ConcurrentModificationException` - `it.remove()` or `removeIf` are the
  correct tools.
- `break`/`continue` with labels for nested loops; labels expire with
  their statement.
- Definite assignment: path-based proof at compile time, ternaries that do
  not count as assignment on skipped paths, and blank `final` locals that
  must be written exactly once.

Next: Arrays and strings - fixed rows of slots, immutable text, and the
`==` question every interview still asks.
