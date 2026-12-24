---
layout: default
title: Operators and expressions
parent: Java
nav_order: 3
---

# Operators and expressions

An expression is any combination of values and operators that boils down to
one value. The operator set is small and familiar - arithmetic, comparison,
boolean logic, a few bit tricks, one ternary - and most of it behaves as you
expect. Four rules do not: `+` changes meaning the moment a `String` shows
up, compound assignment narrows types quietly, `==` asks a different
question depending on what it sees, and `i = i++` throws an increment away
without complaining.

This chapter covers those rules, the bitwise operators behind flags and
hashing, and the slice of precedence that changes what your code does. Every
snippet runs as written; broken lines carry the compiler error beside them.
Bring a JDK (17 or newer) and a scratch `Main.java` - same as
[chapter 02](02-types-and-variables.md).

## 3.1 Arithmetic: `/` truncates and `%` follows the dividend

Two details of `+ - * / %` bite everyone: integer division truncates, and
the remainder carries the sign of the dividend.

```java
public class Main {
    public static void main(String[] args) {
        System.out.println(7 / 2);          // Output: 3   - integer division
        System.out.println(-7 / 2);         // Output: -3  - toward zero, not toward -inf
        System.out.println(7 % 3);          // Output: 1
        System.out.println(-7 % 3);         // Output: -1  - sign of the dividend
        System.out.println(7 % -3);         // Output: 1
        System.out.println(-7 % -3);        // Output: -1

        int a = -7, b = 3;
        System.out.println(a == (a / b) * b + a % b);   // Output: true
        int i = -3, n = 5;
        System.out.println(((i % n) + n) % n);          // Output: 2 - positive modulo
        System.out.println(10.0 / 0);                   // Output: Infinity
        System.out.println(0.0 / 0);                    // Output: NaN
    }
}
```

Java kept C's rule: `/` on two integers discards the fraction and truncates
*toward zero*. The remainder is whatever division left behind, pinned down by
one identity: `a == (a / b) * b + a % b`. With `a = -7, b = 3`, division
gives `-2`, so the remainder is `-7 - (-6)` = `-1`. The sign rule is not a
separate decision - it falls out of the rounding.

Three consequences worth keeping:

- **Wrap-around math needs `((i % n) + n) % n`** - raw `%` goes negative
  with the dividend, wrong for ring buffers and scroll offsets.
- **Averages need one floating-point operand**: `(min + max) / 2.0` (§2.8).
- **Integers throw on `/ 0`, floats reach `Infinity`/`NaN`, and `+`/`*` wrap
  silently** - check the denominator first; use `Math.addExact` where a
  wrong answer costs money.

## 3.2 Compound assignment: the cast nobody wrote

`+= -= *= /= %= &= |= ^= <<= >>= >>>=` look like shorthand for the obvious
thing. They are - plus a cast:

```
E1 op= E2   is defined as   E1 = (T) ((E1) op (E2))     where T is the type of E1
```

The cast is in the operator's definition, which is why one of these compiles
and the other does not:

```java
public class Main {
    public static void main(String[] args) {
        byte b = 100;
        b += 1;                        // compiles: b = (byte)(b + 1)
        // b = b + 1;                 // error: incompatible types:
                                      // possible lossy conversion from int to byte
        System.out.println(b);         // Output: 101

        b = 127;
        b += 1;                        // the hidden cast narrows: (byte) 128
        System.out.println(b);         // Output: -128 - wraps, silently

        int n = 10;
        n *= 2.5;                      // n = (int)(10 * 2.5)
        System.out.println(n);         // Output: 25 - the .0 is gone

        char c = 'z';
        c += 3;                        // (char)(122 + 3)
        System.out.println(c);         // Output: }
    }
}
```

Read the desugaring again: `b + 1` produces an `int` (§2.8), and storing an
`int` in a `byte` needs permission. `b += 1` grants it *inside the
operator*, so the compiler never proves the value fits - and never warns
when it does not. Convenient for `sum += x` widening into a `long`; a trap
for `byte` counters and `char` rotation.

Two more properties: the left-hand side is evaluated **once**
(`arr[f()] += 10` calls `f()` once, the expanded form twice), and
**`String +=` is concatenation**:

```java
public class Main {
    public static void main(String[] args) {
        String s = "count: ";
        s += 1 + 2;                    // the whole right side is one operand
        System.out.println(s);         // Output: count: 3

        String t = "n = ";
        t = t + 1 + 2;                 // left to right: ((t + 1) + 2)
        System.out.println(t);         // Output: n = 12

        s = null;
        s += " items";                 // null prints as the text "null"
        System.out.println(s);         // Output: null items
    }
}
```

Note lines one and four: `+=` takes the whole right side as one operand;
plain `+` chains left to right - section 3.7.

## 3.3 `==` and `!=`: one symbol, two questions

On primitives `==` asks *"same value?"* - after promotion (`1 == 1.0`,
`'a' == 97`). On references it asks *"same object?"* Both are legal, so the
compiler cannot stop you asking the wrong one:

```java
public class Main {
    public static void main(String[] args) {
        System.out.println(1 == 1.0);           // Output: true - int promoted
        System.out.println('a' == 97);          // Output: true - char promoted

        Integer x = 200, y = 200;
        System.out.println(x == y);             // Output: false - two boxes
        System.out.println(x.equals(y));        // Output: true
        System.out.println(x == 200);           // Output: true - x unboxed first

        Integer a = 127, b = 127;
        System.out.println(a == b);             // Output: true - the -128…127 cache

        String s1 = "hi", s2 = new String("hi");
        System.out.println(s1 == s2);           // Output: false - different objects

        // Integer maybe = null;
        // System.out.println(maybe > 0);       // throws: null unboxed for comparison
    }
}
```

`x == 200` works because a primitive opposite a wrapper unboxes it. That
friendly exception dies on `null`: `< <= > >=` also unbox, and they only
work on numbers - `s1 < s2` for two strings is `bad operand types for
binary operator '<'`. So every `Integer < Integer` is a value comparison
hiding behind a reference type, plus a potential `NullPointerException`.

The rules that keep you out of trouble:

- **Primitives**: `==`, `!=`, `<`, `>` compare values. Use them freely.
- **Objects**: `==` is identity, `equals` is content, `compareTo` is order
  (chapter 5).
- **Boxed numbers**: unbox first, or `equals`/`compareTo`; never let a
  possibly-`null` box reach `<`.
- **Doubles**: `==` on computed values is wrong regardless (§2.8) - use an
  epsilon.

**Chaining comparisons does not compile**, which surprises anyone from math
or Python:

```java
public class Main {
    public static void main(String[] args) {
        int n = 5;
        // boolean ok = 0 < n < 10;
        // error: bad operand types for binary operator '<'
        //   first type:  boolean
        //   second type: int
        boolean ok = n > 0 && n < 10;      // the correct form
        System.out.println(ok);            // Output: true
    }
}
```

`0 < n < 10` parses as `(0 < n) < 10`: the first comparison yields a
`boolean`, and `boolean < int` is meaningless - Java has no implicit "truth
is 1" conversion (§2.1), so it is a type error rather than a wrong answer
at runtime.

## 3.4 `&&`, `||`, `!` - and why short-circuiting is a feature

`&&` needs both sides, `||` needs one, `!` flips. What matters is *when* the
right side runs:

```java
public class Main {
    public static void main(String[] args) {
        boolean a = true, b = false;
        System.out.println(a && b);    // Output: false
        System.out.println(a || b);    // Output: true
        System.out.println(!a);        // Output: false
        System.out.println(a & b);     // Output: false - both sides always run
        System.out.println(a ^ a);     // Output: false - xor: different is true

        String s = null;
        if (s != null && s.length() > 0) {     // right side never evaluated
            System.out.println("non-empty");
        } else {
            System.out.println("guard held");  // Output: guard held
        }
        if (s == null || s.isBlank()) {        // skipped once the first is true
            System.out.println("empty or null");   // Output: empty or null
        }
    }
}
```

With `&&` the right operand runs only when the left is `true`; with `||`,
only when the left is `false`. That is a language guarantee, not an
optimization - and it is why the null-guard idiom exists: the right operand
may *depend* on the left one being true. `name != null && name.length() > 0`
never calls `length()` on `null`; `den != 0 && total / den > limit` never
divides by zero; `map.containsKey(k) && map.get(k) > 0` never unboxes a
`null` box. Each would throw - or need a nested `if` - without
short-circuiting. Flip the order (`s.length() > 0 && s != null`) and it
compiles, then throws.

`&`, `|`, `^` on booleans are the same operations with the safety off - both
sides always run - and `^` means "different". You want that when every check
must run even after one has failed: `valid &= checkName(n); valid &=
checkAge(a);` collects every error, where `&&` would skip the second call
the moment the first returned `false`. Same symbols are bitwise on integers
(next section) - Java picks the meaning from the operand types.

## 3.5 Bits: `& | ^ ~` and the three shifts

An `int` is 32 bits in two's complement, bit 31 being the sign (§2.1):

```java
public class Main {
    public static void main(String[] args) {
        System.out.println(12 & 10);       // Output: 8     - bits set in both
        System.out.println(12 | 10);       // Output: 14    - bits set in either
        System.out.println(12 ^ 10);       // Output: 6     - bits set in exactly one
        System.out.println(~5);            // Output: -6    - always -x - 1

        System.out.println(-8 >> 1);       // Output: -4    - sign bit copied in
        System.out.println(-8 >>> 1);      // Output: 2147483644 - zeros copied in
        System.out.println(-1 >>> 24);     // Output: 255   - top byte, read unsigned
        System.out.println(1 << 31);       // Output: -2147483648 - sign bit set
        System.out.println(1 << 32);       // Output: 1     - shift count wraps at 32
    }
}
```

- **`<<`** shifts bits up, dropping the top - into bit 31 and the number
  goes negative. The distance is masked to 5 bits, so `1 << 32` is `1`.
- **`>>`** copies the sign: an arithmetic shift, so division by two rounded
  *down* - `-7 >> 1` is `-4` while `-7 / 2` is `-3`. Two rounding rules in
  one language: division toward zero, shift toward negative infinity.
- **`>>>`** fills with zeros and discards the sign: `-8 >>> 1` is
  `2147483644`, `-1 >>> 24` is `255`.

Nobody reaches for `>>>` to divide. It is for when you care about the
*pattern* rather than the number: pulling a byte out of an `int`
(`(x >>> 24) & 0xFF`), spreading a hash's high bits downward (what `HashMap`
does with every key), reading protocol fields unsigned. Bytes, shorts, and
chars promote to `int` first, so `byte b = -1; b >>> 24` is `255`.

The `& | ^` trio runs on those same bits as flag masks: `perms = READ | WRITE`
sets bits, `perms |= EXEC` adds one, `perms &= ~WRITE` clears one, and
`perms ^ EXEC` toggles it - one bit per flag, with `perms & EXEC` answering
"is this flag set?" as `0` or the bit itself. In short: `>>` when the sign
matters, `>>>` when it is a bit pattern (hashes, masks, unsigned reads),
`<<` for powers of two and packing fields.

## 3.6 The ternary: `cond ? a : b`

The ternary is a two-branch `if` that produces a value. Three things to know
before it bites you:

```java
public class Main {
    public static void main(String[] args) {
        int n = 7;
        String label = n == 1 ? "item" : "items";
        System.out.println(n + " " + label);        // Output: 7 items

        System.out.println(n != 0 ? 100 / n : 0);   // Output: 14 - only one side runs
        System.out.println(true ? 1 : 2.0);         // Output: 1.0 - branches promote like +

        int a = 1, b = 2, c = 3;
        boolean flag = true;
        // flag ? a : b = c;
        // error: unexpected type
        //   required: variable
        //   found:    value
        a = flag ? b : c;                           // the form that works
        System.out.println(a);                      // Output: 2
    }
}
```

1. **It is lazy.** Only the chosen branch runs, so `n != 0 ? 100 / n : 0`
   never divides by zero - the reason to branch inside the expression instead
   of computing first.
2. **Both branches go through type promotion** like `+` (§2.8), so
   `true ? 1 : 2.0` is `1.0`, not `1`.
3. **Assignment binds looser than `?:`, so it does not parse how you hope.**
   `flag ? a : b = c` reads as `(flag ? a : b) = c` - and a conditional
   expression is a value, not a place to store into, so javac says
   `required: variable, found: value`. Write `a = flag ? b : c`.

Nesting works because `?:` is right-associative:
`x > 0 ? "pos" : x < 0 ? "neg" : "zero"`. One level is fine; two and you
start adding parentheses and re-reading the line. Past that it is an
`if/else`, and past *that* a `switch` - multi-way choices belong to
[chapter 04](04-control-flow.md), not to a chain of ternaries.

## 3.7 Precedence that matters, and the `+` that changes jobs

Java has around 40 precedence levels. You need these, and only when two
operators meet on one line without parentheses:

| Level | Operators | Why it matters |
| --- | --- | --- |
| 1 | postfix `a++`, `arr[i]`, `obj.m()` | before everything else |
| 2 | unary `+ - ! ~ ++ --`, casts `(int)` | `!a == b` is `(!a) == b` |
| 3 | `* / %` | |
| 4 | `+ -` (and the string `+`) | `2 + 3 * 4` is 14 |
| 5 | `<< >> >>>` | `1 << 2 + 3` is **32**, not 7 |
| 6 | `< <= > >=` | no chaining allowed |
| 7 | `== !=` | binds tighter than `&&` |
| 8-10 | `&`, `^`, `\|` | boolean "and/or", no short-circuit |
| 11-12 | `&&`, `\|\|` | short-circuiting |
| 13 | `?:` | right-associative |
| 14 | `= += -= *= …` | lowest of all, right-associative |

Take three: **assignment is the loosest operator**, so the right side is
computed before anything is stored; **equality binds tighter than `&&`**,
which is why `a == b && c == d` needs no parentheses; **additive binds
tighter than shift** - `1 << 2 + 3` is `1 << 5` = 32. Precedence only
resolves ambiguity, never improves clarity: when two operators meet without
parentheses, add them.

Now `+`, which needs a section of its own:

```java
public class Main {
    public static void main(String[] args) {
        System.out.println(1 + 2 + "3");      // Output: 33  - arithmetic first, then text
        System.out.println("1" + 2 + 3);      // Output: 123 - text from the very first pair
        System.out.println("x" + 1 + 2 + 3);  // Output: x123

        // Object o = 1;
        // System.out.println(o + 1);
        // error: bad operand types for binary operator '+'
        //   first type:  Object
        //   second type: int
    }
}
```

Two rules explain it:

1. **`+` groups left to right.** `1 + 2 + "3"` evaluates `(1 + 2)` first -
   two `int`s, so arithmetic - and only then meets `"3"` and flips to
   concatenation: `"33"`. `"1" + 2 + 3` meets a `String` in its first pair,
   so every later `+` concatenates: `"123"`. Only one string conversion
   happens per pair, so non-string operands become text - `1 + 2 + "3"`
   appends the character `2`, it never adds to the string.
2. **The decision comes from the *static* type, at compile time.** The
   commented-out `Object o = 1; o + 1` proves it: `o` is neither a number
   nor a `String`, so neither meaning applies - whatever the value inside
   is. The runtime value never gets a vote.

Fix habits: parenthesize the arithmetic (`"total: " + (1 + 2)`), and move
loop concatenation into a `StringBuilder` - `+` in a loop is O(n²), which
[chapter 05](05-arrays-and-strings.md) measures in detail.

## 3.8 `i++` inside an expression: the increment that vanishes

As standalone statements `i++` and `++i` do exactly the same thing. Inside a
larger expression they differ: the postfix form *is* the old value, the
prefix form is the new one.

```java
public class Main {
    public static void main(String[] args) {
        int i = 5;
        System.out.println(i++);     // Output: 5 - postfix hands back the old value
        System.out.println(i);       // Output: 6 - then the bump lands
        System.out.println(++i);     // Output: 7 - prefix bumps first
        System.out.println(i);       // Output: 7

        int j = 0;
        j = j++;                     // the no-op that baffles everyone
        System.out.println(j);       // Output: 0 - unchanged

        int k = 0;
        k = k++ + 1;                 // reads as "bump, then add one"
        System.out.println(k);       // Output: 1 - not 2
    }
}
```

Step through `j = j++` and there is no mystery, just an order of operations
that defeats intuition: read `j` (0) as the expression's value, store `1`
back into `j`, then store the expression's value (0) into `j` - the
assignment happens last and overwrites the increment. The bump is real; the
assignment undoes it. Java defines each operator independently and forbids
nothing, so the combination is legal - and reproducible, unlike some C/C++
versions of this puzzle.

The habit that keeps you out of it: **one write per variable per
expression.** `i++` on its own line is always unambiguous;
`i = i++`, `arr[i++] = i++`, and `f(i++, i++)` are lines you will re-read
five times and still mispredict. Reading has the same rule:
`System.out.println(i++)` prints the old value while `i` moves on - the
printed number and the stored number disagree, which is how confusing lines
end up in bug reports.

## 3.9 Expression statements versus expressions

An expression computes a value. An expression *statement* is one of a very
short list of expressions used as a statement - and Java refuses everything
else:

```java
public class Main {
    public static void main(String[] args) {
        int a = 1;
        a = 2;                 // assignment - a statement
        a++;                   // increment/decrement - a statement
        Math.abs(a);           // method call - a statement, result discarded
        new String("hi");      // object creation - a statement, object discarded

        // a + 1;             // error: not a statement
        // a < 1;             // error: not a statement
        // true ? 1 : 2;      // error: not a statement
        System.out.println(a); // Output: 2
    }
}
```

The JLS allows exactly four kinds of statement expression: assignment,
pre/post increment and decrement, method invocation, and class instance
creation. Everything else - `a + 1`, `a < 1`, a bare ternary - is a
perfectly good expression that cannot stand alone, and javac says
`not a statement`.

Why so strict: Java has no "evaluate and discard" form, because a statement
has to *do* something. That turns two beginner bugs into compile errors
instead of silent nothing - a comparison where an `if` was meant (`a < b;`)
and arithmetic where output was meant (`a + 1;`). It cuts the other way
too: `Math.abs(a);` runs and discards its result, almost always a missing
`println` or a forgotten assignment.

## Where this shows up in real projects

1. **Loop and index math** - `i < arr.length` as the bound,
   `i % ring.length` for round-robin buffers, `((i % n) + n) % n` for
   offsets that go negative.
2. **Validation chains** - `age >= 18 && age < 65`,
   `s != null && !s.isEmpty()`, `den != 0 && num / den > threshold`: every
   `&&` is a guard the right side depends on.
3. **Accumulators** - `total += price`, `count++`, `flags |= READ` in tight
   loops. The compound assignment keeps the target's type, so a `long`
   total and a `byte` counter differ from their `int` siblings.
4. **Flags, packed fields, and hashing** - permission masks, color packing
   (`0xFF000000 | rgb`), headers unpacked with `>>>` and `& 0xFF`, and
   `(h ^ (h >>> 16))` spreading hash bits in `HashMap` - choosing `>>`
   there would fold the sign into every hash.
5. **Display strings** - `count + (count == 1 ? " item" : " items")`,
   `"id=" + id + ", total=" + total`: ternary for shape, parentheses for
   arithmetic, `+` for joining.
6. **Comparing domain values** - `equals` for objects, `compareTo` /
   `Double.compare` for ordering, `==` only for primitives and `enum`
   constants (`status == Status.ACTIVE` is safe - enums are singletons).

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `-7 % 3` is `-1` where you wanted `2` | Division truncates toward zero, so the remainder carries the dividend's sign | `((x % n) + n) % n` for a positive remainder |
| `b = b + 1;` fails while `b += 1` compiles, and `b += 1` turns 127 into −128 | `op=` is *defined* as `b = (T)(b + 1)` - the cast narrows, so two's-complement arithmetic wraps | Keep `+=` and keep counters in `int`; write `(byte)(b + 1)` on purpose |
| `0 < n < 10` gives `bad operand types for binary operator '<'` | It parses as `(0 < n) < 10`, comparing a `boolean` with an `int` | `n > 0 && n < 10` |
| `flag ? a : b = 3` gives `required: variable, found: value` | Assignment binds looser than `?:`, so it parses as `(flag ? a : b) = 3` | `a = flag ? b : c` |
| `NullPointerException` on a line that "just compares" | `<`, `>`, `<=`, `>=` unbox boxed numbers, and the box is `null` | Compare primitives, or null-check first |
| `"total: " + 1 + 2` prints `total: 12`, `1 + 2 + "3"` prints `33` | `+` groups left to right; each pair flips to concatenation once it meets a `String` | `"total: " + (1 + 2)` - parenthesize the arithmetic first |
| `i = i++` leaves `i` unchanged | The postfix value is the old one; the assignment overwrites the bump | One write per variable per expression |
| `-8 >>> 1` prints `2147483644` instead of `−4` | `>>>` fills with zeros and ignores the sign bit; `>>` copies it | `>>` for arithmetic, `>>>` for bit patterns |

## Practice

Work these in one `Main.java`, breaking each one on purpose before fixing it.

1. Sign lab: print `7 / 2`, `-7 / 2`, `7 % 3`, `-7 % 3`, `7 % -3`, `-7 % -3`,
   assert `a == (a / b) * b + a % b`, and build the positive-modulo helper
   for `i = -3`, `n = 5`. **Observe:** the remainder follows the dividend;
   the helper returns `2`.
2. Compound assignment: print `byte b = 127; b += 1;`, uncomment `b = b + 1`
   and read the error, then run `n *= 2.5` and `c += 3`.
   **Observe:** the cast wraps to `-128`, the expanded form refuses to
   compile, `n` becomes `25`, `c` becomes `}`.
3. Comparison gauntlet: `1 == 1.0`, `'a' == 97`, `Integer`s at 127 and 128
   with `==` and `equals`, `x == 200`, literal vs `new String("hi")`,
   `0 < n < 10`, `Integer m = null; m > 0`.
   **Observe:** values vs objects, chaining does not compile, the null box
   throws at unboxing.
4. Short-circuit lab: null guard with `&&`, division guard with
   `den != 0 && ...`, rewrite both with `&`, then two
   `valid &= check(...)` calls. **Observe:** `&&` stops at the first
   `false`; `&` runs everything.
5. Bit box: `12 & 10`, `12 | 10`, `12 ^ 10`, `~5`, `-8 >> 1`, `-8 >>> 1`,
   `-1 >>> 24`, `1 << 31`, `1 << 32`, `byte b = -1; b >>> 24`.
   **Observe:** `~x` is `-x - 1`, `>>` keeps the sign and `>>>` does not,
   the shift distance wraps at 32.
6. Ternary and precedence: `2 + 3 * 4`, `1 << 2 + 3`, `true ? 1 : 2.0`;
   then `flag ? a : b = c`, read the error, fix as `a = flag ? b : c`.
   **Observe:** precedence changes the answer before any parenthesis
   appears, and assignment loses to `?:`.
7. Concat and increments: `1 + 2 + "3"`, `"1" + 2 + 3`,
   `s += 1 + 2` vs `s = s + 1 + 2`, `j = j++`, `k = k++ + 1`, `i++` twice,
   `a + 1;`. **Observe:** `+` flips pair by pair, `+=` keeps its right side
   grouped, the increments discard their bump, a bare expression is not a
   statement.

## Questions

1. What does `-7 % 3` evaluate to, what does `-7 / 2` evaluate to, and why
   does the remainder carry the sign of the dividend?
2. Why does `byte b = 100; b += 1;` compile while `byte b = 100; b = b + 1;`
   does not, and what happens when `b += 1` runs at 127?
3. What is the difference between `==` on two primitives and `==` on two
   references? Why does `Integer a = 127; Integer b = 127; a == b` print
   `true` while the same code with `128` prints `false`?
4. Why is `0 < n < 10` a compile error, and what does `flag ? a : b = 3`
   actually parse as?
5. Why is short-circuiting `&&` a feature rather than a limitation? Give one
   guard that would fail without it, and one case where `&` on booleans is
   the right choice.
6. What is the difference between `>>` and `>>>`? What do `-8 >> 1` and
   `-8 >>> 1` print, and where does the difference come from?
7. Explain two traps: (a) why does `1 + 2 + "3"` print `33` while
   `"1" + 2 + 3` prints `123`, and (b) why does `i = i++` leave `i` unchanged?

## Answers

1. **`-7 % 3` is `-1` and `-7 / 2` is `-3`.** Division truncates toward
   zero, so `-7 / 3` is `-2` and `a == (a / b) * b + a % b` gives
   `-7 - (-2 * 3)` = `-1`. That rounding is what gives the leftover the
   dividend's sign. For an always-positive remainder, `((a % b) + b) % b`.

2. **`op=` contains a cast by definition:** `b += 1` means
   `b = (byte)(b + 1)`, so the narrowing is part of the operator. The
   expanded form promotes `b + 1` to `int` (§2.8), and storing an `int` in
   a `byte` needs your permission: `error: possible lossy conversion from
   int to byte`. At 127 the hidden cast turns `128` into `-128` - silent
   wrap-around.

3. **On primitives `==` compares values; on references it compares object
   identity.** `Integer.valueOf` caches −128…127, so both `127`s are one
   object (`true`), while `128` is not cached and two separate boxes
   compare `false` even though their values match: `Integer e = 128,
   f = 128; e == f` is `false`, `e.equals(f)` is `true`. Use `equals` - or
   unbox both sides and compare `int`s.

4. **`0 < n < 10` parses as `(0 < n) < 10`.** The first comparison yields a
   `boolean`, and `boolean < int` is meaningless where `true` is not a
   number, so javac reports `bad operand types for binary operator '<'`;
   write `n > 0 && n < 10`. **`flag ? a : b = 3` parses as
   `(flag ? a : b) = 3`** - assignment is the lowest-precedence operator,
   so the ternary grabs its operands first, and a conditional expression is
   not a variable: `required: variable, found: value`. Write
   `a = flag ? b : c`.

5. **Because the right operand may depend on the left one's result.**
   `s != null && s.length() > 0` never calls `length()` on `null`;
   `den != 0 && total / den > limit` never divides by zero;
   `map.containsKey(k) && map.get(k) > 0` never unboxes a `null` box.
   **`&` fits when every check must run even after one failed**:
   `valid &= checkName(n); valid &= checkAge(a);` collects every error,
   where `&&` would skip the second call.

6. **`>>` is arithmetic: it copies the sign bit. `>>>` is logical: it fills
   with zeros.** So `-8 >> 1` prints `-4` (halved, rounded toward negative
   infinity) while `-8 >>> 1` prints `2147483644` - the same 32 bits read
   unsigned, because bit 31 was zero-filled. Use `>>` when the sign
   matters, `>>>` for hashes, masks, and unsigned byte extraction
   (`-1 >>> 24` is `255`).

7. **(a) `+` groups left to right, and each pair is decided by the static
   types of its two operands.** `1 + 2 + "3"`: the first pair is two
   `int`s, so arithmetic gives `3`, and only then does `"3"` flip it to
   `"33"`. `"1" + 2 + 3` starts with a `String`, so every `+`
   concatenates: `"123"`. The decision is compile-time: `Object o = 1;
   o + 1` does not compile, whatever `o` holds. **(b) `i++` evaluates to
   the value *before* the bump**, and the bump is a side effect. In
   `j = j++` the old `0` is read as the value, `j` becomes `1`, then the
   assignment stores `0` back - overwriting the bump.

## What you know now

- Integer division truncating toward zero, `-7 % 3 == -1` as a consequence of
  that rounding, and the positive-modulo trick for wrap-around math.
- Compound assignment desugars with a hidden cast: why `b += 1` compiles,
  `b = b + 1` does not, and how 127 becomes −128 silently.
- `==` on primitives versus on references, the wrapper cache at 127/128, and
  unboxing `null` through `<`/`>`.
- Short-circuit `&&`/`||` as the guarantee behind null guards, and `&`/`|`
  as the always-run versions for collecting every validation error.
- The parse traps: chained comparison (`(0 < n) < 10`) and
  `flag ? a : b = c` parsed as an assignment to a value.
- The bitwise operators and the three shifts - `>>` keeps the sign, `>>>`
  fills zeros, `<<` wraps at 32 - and where each is used.
- The precedence slice that matters, and `+` deciding pair by pair, by
  static type, between arithmetic and concatenation.
- `i = i++` discarding its own increment, and the four kinds of expression
  Java accepts as statements.

Next: Control flow - conditions, loops, `switch`, and where a ternary chain
should have stopped being a ternary chain.
