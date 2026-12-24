---
layout: default
title: Types and variables
parent: Java
nav_order: 2
---

# Types and variables

Every value in Java has a type, and the type decides three things: how much
memory the value takes, which operations the compiler lets you write, and what
happens when the value runs out of room. This chapter: the eight primitives,
what a variable *actually holds* when its type is an object, the wrapper
classes Java inserts when a primitive has to pretend to be an object, and the
conversion rules that decide whether `1 + 2.0` gives you `3` or `3.0`.

Java has two families of types: **primitives** (eight of them, plain values,
no object anywhere) and **reference types** (everything else - `String`, your
own classes, arrays). And conversions are never silent in both directions:
Java widens for you and makes you cast to narrow. Almost every type bug in
Java is one of those two families colliding.

You'll want a JDK (17 or newer) and a scratch `Main.java`. Every snippet
compiles as written; outputs are in the comments.

## 2.1 The eight primitives

A primitive is a value the JVM stores *inline* - in the variable, the field,
or the array slot itself. No object, no header, no `null`:

| Type | Bits | Range or precision | Default |
| --- | --- | --- | --- |
| `byte` | 8 | −128 … 127 | `0` |
| `short` | 16 | −32,768 … 32,767 | `0` |
| `int` | 32 | ±2.1 billion | `0` |
| `long` | 64 | ±9.2 quintillion | `0` |
| `float` | 32 | ~6-7 significant digits | `0.0f` |
| `double` | 64 | ~15-16 significant digits | `0.0` |
| `char` | 16 | 0 … 65,535 (a UTF-16 code unit) | `'\u0000'` (the zero character) |
| `boolean` | 8-ish | `true` or `false` | `false` |

```java
public class Main {
    public static void main(String[] args) {
        System.out.println(Integer.SIZE + " bits, max " + Integer.MAX_VALUE);
        System.out.println(Long.SIZE + " bits, max " + Long.MAX_VALUE);
        System.out.println((int) Character.MAX_VALUE + " max char value");
        System.out.println(1.7976931348623157E308 + " is a double");
    }
}
// Output:
// 32 bits, max 2147483647
// 64 bits, max 9223372036854775807
// 65535 max char value
// 1.7976931348623157E308 is a double
```

Why so many sizes? Memory. An `int[]` of a million elements uses 4 MB; the
same data as `long[]` uses 8 MB, and as `Integer[]` (objects) roughly 20 MB.
Pick the smallest type that can't overflow, and change it only when it does.

Three quirks of the list:

- **`boolean` has no numeric value.** You cannot write `int n = true;` or
  `true == 1`. The JVM spec deliberately doesn't say how many bits it takes -
  HotSpot uses a byte - because the language refuses to let you find out.
- **`char` is unsigned.** Any `char` is a number from 0 to 65,535, and
  arithmetic on it works (`'Z' - 'A'` is 25). It is a UTF-16 *code unit*, so an
  emoji is two `char`s - see §5.8 of the arrays-and-strings chapter before you
  slice text.
- **There is no `String` primitive.** `String` is a class. That distinction is
  worth money later (§2.5, §2.6).

You also cannot put a primitive where an object is expected. `List<int>` is a
compile error - generics only accept reference types - which is exactly why
the wrappers in §2.6 exist.

## 2.2 Literals: writing values down, and the three that refuse

A literal's type is decided by how you write it: no suffix means `int`,
a decimal point means `double`:

```java
public class Main {
    public static void main(String[] args) {
        int decimal = 42;
        int hex = 0xFF;              // 255
        int binary = 0b1010;         // 10
        int octal = 017;             // 15 - a leading zero means octal
        long big = 10_000_000_000L;  // L marks it as long
        double pi = 3.14;            // decimal point -> double
        float f = 3.14f;             // f marks it as float
        char letter = 'A';
        boolean done = false;

        System.out.println(hex + " " + binary + " " + octal);  // Output: 255 10 15
        System.out.println(big);                               // Output: 10000000000
        System.out.println(f);                                 // Output: 3.14
    }
}
```

Underscores are readability only - `1_000_000` is `1000000`. They may not
touch the start, the end, or a decimal point: `1_.0` does not compile.

Now the three literals that fight back:

```java
long nope = 10_000_000_000;   // error: integer number too large
byte b = 128;                 // error: possible lossy conversion from int to byte
float g = 3.14;               // error: possible lossy conversion from double to float
```

Read each error as a *question with an answer*:

1. `10_000_000_000` has no suffix, so it is an `int` literal - and it exceeds
   `Integer.MAX_VALUE` (2,147,483,647) before your code runs. Fix:
   `10_000_000_000L`. Literals are range-checked at compile time, so this typo
   never becomes a wrong number at runtime.
2. `byte b = 128;` - the literal starts life as an `int`, and 128 does not fit
   in a `byte`. Even a constant must fit its target. `byte b = 127;` compiles;
   `(byte) 128` compiles too and gives you **−128** (wrapping - see §2.7).
3. `float g = 3.14;` - every decimal literal is a `double`, and narrowing
   needs your permission. Write `3.14f`.

Overflow at *runtime* is worse, because nothing complains:

```java
int maxed = Integer.MAX_VALUE;
System.out.println(maxed + 1);                    // Output: -2147483648
System.out.println(Math.addExact(maxed, 1));      // throws ArithmeticException
```

Two's-complement wrap-around is one CPU instruction; a range check on every
`+` is not. Java checks what cheaply corrupts programs (nulls, array bounds)
and lets arithmetic wrap. When a number must not wrap - counters, IDs, money -
use `Math.addExact` and friends.

## 2.3 Declaring, initializing, scoping

The shape is `Type name = value;`, and the compiler enforces three rules:

```java
public class Main {
    public static void main(String[] args) {
        int count = 3;          // declared and initialized together

        {                       // a block opens a new scope
            int inner = 10;     // visible only inside the block
            System.out.println(inner);   // Output: 10
        }
        // System.out.println(inner);    // error: cannot find symbol

        final int limit = 10;            // final = assign once
        // limit = 20;                   // error: cannot assign a value to final variable limit
        System.out.println(count + limit);   // Output: 13
    }
}
```

1. **Locals must be assigned before they are read.** Delete the
   `count = 3` line and the compiler says `variable count might not have been
   initialized`. Fields (§2.4) don't have this problem because they get
   defaults; locals get *nothing* - the JVM doesn't zero the stack slot for
   speed, so the language makes sure you never read it.
2. **Scope runs from the declaration to the closing brace.** Use a variable
   after its block and you get `cannot find symbol`. And a local may not
   shadow another local in the same method - a second `int count` inside the
   block is `variable count is already defined in method main`. (Shadowing a
   *field* is legal, which is why people assume both work.)
3. **`final` freezes a binding, not the object.** `final List<String> xs = ...`
   still lets you `xs.add(...)`. It stops reassignment - it tells the next
   reader "this handle never moves."

Naming is conventional: `camelCase` for variables, `PascalCase` for types.
The compiler will happily accept `int String = 5;` - don't.

## 2.4 What a variable holds: values versus references

A primitive variable holds **the value**. A reference variable holds **a
handle to an object** - not the object itself. That one line explains most
Java behavior:

```
  int x = 5;                      String s = "hi";

  ┌─────┐                         ┌─────┐          ┌──────────────┐
  │  5  │  the value IS here      │ ref │ ───────▶ │  "hi"        │
  └─────┘                         └─────┘          │  (an object  │
                                                   │   on heap)   │
                                                   └──────────────┘

  copying x copies 5               copying s copies the arrow, not the text
```

```java
public class Main {
    public static void main(String[] args) {
        int x = 5;
        int y = x;
        y = 9;
        System.out.println(x + ", " + y);      // Output: 5, 9 - independent

        int[] a = {1, 2};
        int[] b = a;
        b[0] = 99;
        System.out.println(a[0]);              // Output: 99 - same array object

        String s = "hi";
        String t = s;
        t = "bye";
        System.out.println(s + ", " + t);      // Output: hi, bye - new object, new arrow
    }
}
```

Assignment of a reference never copies the object; it copies the pointer.
Mutation through one name shows up through every other name pointing at the
same object - the whole aliasing bug family, in three lines.

**`null` is the empty reference**: "points at nothing." A reference variable
with no object behind it fails the moment you use it:

```java
String s = null;
System.out.println(s.length());   // throws NullPointerException
```

Fields get `null` (and primitives get `0` / `false`) automatically; locals get
nothing until you assign them (§2.3). So a fresh `String[] names = new String[3]`
is three `null`s, not three `""` - the first thing every array of objects does
is throw `NullPointerException` at someone.

## 2.5 String: the reference type you meet first

`String` is a class, so `String s` is a handle like any other - but two of its
properties make it the exception that teaches the rule:

```java
public class Main {
    public static void main(String[] args) {
        String a = "hello";
        String b = a.toUpperCase();     // looks like a mutation...
        System.out.println(a);          // Output: hello - ...but isn't
        System.out.println(b);          // Output: HELLO - a different object

        String s = null;
        // s.length();                  // NullPointerException, same as any reference
    }
}
```

**Strings are immutable.** Every method that seems to edit a string returns a
new one. That costs allocations (a `+` in a loop is O(n²) - the classic
performance trap), and it buys thread safety, safe sharing, and a hash code
that never goes stale. The full treatment - the string pool, `==` versus
`.equals()`, `StringBuilder` - is chapter 5 of this course; the short version
is that `==` compares handles and `equals` compares characters.

**`+` does double duty.** If either operand of `+` is a `String`, the whole
expression becomes concatenation, and every non-string operand gets converted
to text. `+` groups left to right, which is where the classic surprise lives:

```java
System.out.println("total: " + 1 + 2);     // Output: total: 12   (not 13)
System.out.println(1 + 2 + " items");      // Output: 3 items
System.out.println("answer: " + (1 + 2));  // Output: answer: 3
```

The first one reads a `String` first, flips to concatenation, and appends `2`
as text. Parenthesize the arithmetic. Numbers convert back with
`String.valueOf(n)`; parsing is the real tool - `Integer.parseInt(s)`,
`Double.parseDouble(s)` - and that is how text from `args`, files, and HTTP
becomes a number again.

## 2.6 Autoboxing: what "everything is an object" costs

Generics, collections, and anything generic in the standard library only work
with objects - `List<int>` doesn't compile. So when you need a primitive in an
object-shaped hole, Java wraps it: `int` lives in `Integer`, `double` in
`Double`, `char` in `Character`, `boolean` in `Boolean`. The conversion is
automatic in both directions:

```java
public class Main {
    public static void main(String[] args) {
        Integer n = 42;        // autoboxing:   Integer.valueOf(42)
        int m = n;             // unboxing:     n.intValue()
        System.out.println(m + 1);            // Output: 43

        Integer a = 127;
        Integer b = 127;
        Integer c = 128;
        Integer d = 128;
        System.out.println(a == b);           // Output: true
        System.out.println(c == d);           // Output: false - the trap
        System.out.println(c.equals(d));      // Output: true
    }
}
```

**Why `==` lies here.** `a`, `b`, `c`, `d` are references, and `==` compares
references. `Integer.valueOf` caches every value from **−128 to 127**, so
`a` and `b` really are the same object; `128` is not cached, so `c` and `d`
are two separate boxes and `==` answers `false` while the values are equal.
Always compare wrappers with `equals` (or unbox first). The cache exists
because autoboxing in a tight loop would otherwise allocate millions of
4-to-16-byte objects for numbers you already had.

**The other costs, in order of how often they bite:**

- **Allocations and pointer chasing.** `Integer[]` is objects in a scattered
  heap; `int[]` is one flat block. Boxing in a hot loop shows up in both GC
  pressure and cache misses ([chapter 10](10-collections-and-generics.md) has
  the `int` vs `Integer` trade-off for collections).
- **`null` leaks in.** An `Integer` field defaults to `null`, not `0`, and
  unboxing a `null` throws `NullPointerException` at the line that reads it -
  usually three steps away from the bug. An `int` field can't be `null`, which
  is a real argument for primitives at the edges of your data.
- **Identity has meaning again.** Two `Integer 5`s may be two objects or one,
  depending on the value. For primitives, identity and value are the same
  thing and you never think about it.

Why Java does this at all: primitives are a speed decision (a `long` is eight
bytes in a register, no heap); generics are a uniformity decision (one type
system for everything). Autoboxing bridges the two - and leaks at exactly this
seam.

## 2.7 Widening, narrowing, and casting

Conversions follow one asymmetry: **Java widens silently and makes you narrow
on purpose.** Widening goes to a type that can hold the value; narrowing goes
to one that might not.

```
  byte ──▶ short ──▶ int ──▶ long ──▶ float ──▶ double     (widening: implicit)
              ▲
            char                                            (also: char ▶ int)

  double ──▶ float ──▶ long ──▶ int ──▶ short ──▶ byte      (narrowing: needs a cast)
```

```java
public class Main {
    public static void main(String[] args) {
        // Widening: no cast, no warning
        int i = 42;
        long l = i;
        double d = i;
        float f = i;
        byte b = 42;                     // constant that fits: the one narrowing exception
        System.out.println(l + " " + d + " " + f + " " + b);   // Output: 42 42.0 42.0 42

        // Narrowing: your cast, your responsibility
        double pi = 3.99;
        System.out.println((int) pi);             // Output: 3 - truncates toward zero
        System.out.println((byte) 300);           // Output: 44 - wraps mod 256
        System.out.println((int) 1e10);           // Output: 2147483647 - too big, saturates
        System.out.println(123456789f);           // Output: 1.23456792E8 - ~7 digits survive
    }
}
```

Details that matter:

- **`byte b = 42;` is legal** even though `42` is an `int` literal: the
  compiler proves a *constant* fits the target. `byte b = i;` (a variable)
  is refused - it can't prove anything about runtime values.
- **Narrowing a decimal truncates toward zero**: `(int) 3.99` is `3`, not `4`.
  Rounding is `Math.round(3.99)` (returns `long`) or a cast after adding `0.5`.
- **Narrowing an integer wraps**: `(byte) 300` is `44` because it keeps the
  low 8 bits (`300 − 256`). Narrowing a *double* behaves differently - it
  saturates instead: `(int) 1e10` is too big for `int`, so you get
  `Integer.MAX_VALUE`. Silent, by design - that's why the cast keyword exists.
- **Widening is about type width, not exactness.** `long` → `float` is
  implicit and still loses digits - a `float` keeps ~7 significant digits, so
  `123456789f` prints `1.23456792E8`. If the digits matter, keep the value a
  `double`.

## 2.8 `1 + 2.0`, integer division, and `char` arithmetic

What a mixed expression returns is decided by **binary numeric promotion**:
the narrower operand is converted to the wider one, then the operation runs
in that type.

| Expression | Result type | Why |
| --- | --- | --- |
| `5 / 2` | `int` | both `int`, so the result is `int` - **integer division** |
| `5 / 2.0` | `double` | `double` wins, the `int` is promoted |
| `1 + 2.0` | `double` (`3.0`) | same rule - print it and you see the `.0` |
| `1L + 2` | `long` | `long` wins |
| `3.14f + 1` | `float` | `float` is wider than `int`, then `+ 1` promotes |
| `'a' + 1` | `int` (`98`) | `char` promotes to `int` before adding |
| `true + 1` | compile error | `boolean` never converts to a number |

```java
public class Main {
    public static void main(String[] args) {
        System.out.println(5 / 2);             // Output: 2 - integer division
        System.out.println(5 / 2.0);           // Output: 2.5
        System.out.println(-5 / 2);            // Output: -2 - truncates toward zero
        System.out.println(5 % 2);             // Output: 1 - remainder
        System.out.println(1 + 2.0);           // Output: 3.0
        System.out.println('a' + 1);           // Output: 98 - char is a small int
        System.out.println((char) ('a' + 1));  // Output: b - cast it back
        System.out.println('Z' - 'A');         // Output: 25 - distance between chars
    }
}
```

**Integer division is the gotcha that bites everyone.** `5 / 2` is `2`
because both operands are `int`, so the result type is `int` - a rule Java
inherited from C to keep indices, loop counters, and bit math predictable.
The cost is every average ever computed:

```java
int min = 3, max = 4;
System.out.println((min + max) / 2);       // Output: 3      - wrong, true average is 3.5
System.out.println((min + max) / 2.0);     // Output: 3.5   - one operand changed the answer
```

The fix: make *one* operand floating point (a literal `2.0`, or a cast) and
the whole expression promotes. Note `-5 / 2` is `-2`, not `-3` - division
truncates toward zero, and remainders keep the dividend's sign (`-5 % 2` is
`-1`).

**Floating point has its own surprise.** `double` is binary, and `0.1` has no
exact representation in binary - the same reason `0.1` is repeating in
hexadecimal:

```java
System.out.println(0.1 + 0.2 == 0.3);                        // Output: false
System.out.println(Math.abs(0.1 + 0.2 - 0.3) < 1e-9);        // Output: true
```

Never compare computed `float`/`double` with `==`; compare the distance
against an epsilon, or use exact types (`long` cents for money, `BigDecimal`
when the total gets printed and audited).

## 2.9 `var`: the type you don't write

Since Java 10, a local variable's type can come from its initializer:

```java
public class Main {
    public static void main(String[] args) {
        var count = 10;          // int
        var name = "java";       // String
        var names = new java.util.ArrayList<String>();  // type written once

        // var nothing = null;   // error: cannot infer type for local variable
        System.out.println(count + 1);       // Output: 11
        System.out.println(name.length());   // Output: 4
    }
}
```

`var` is compile-time sugar only: the bytecode is identical to writing the type
out, and the type is still fully checked - reassign `count = "hi"` and it fails
to compile exactly as before. It's for locals (and loop variables), never for
fields or method parameters.

The rule: use `var` when the right-hand side already says the type
(`new ArrayList<>()`, `Files.lines(path)`, a cast), and skip it when the
initializer is vague (`var x = service.get(id);` hides what you actually
got). Modern syntax beyond this - records, pattern matching, switch
expressions - is [chapter 14](14-modern-java-features.md).

## Where this shows up in real projects

1. **Parsing input** - `Integer.parseInt(args[0])`, `Double.parseDouble`
   from a config file, `Long.parseLong` from a JSON field: text in, primitive
   out, `NumberFormatException` when the text lies.
2. **Counters and IDs** - `int` for loop indices and sizes, `long` for file
   sizes, timestamps, and anything above 2.1 billion. A `long` timestamp in an
   `int` field is a bug that shows up as a negative date in 2038's cousin.
3. **Collections of numbers** - `Map<String, Integer>` boxes every value;
   hot loops over it are where `int[]` or primitive-specialized libraries earn
   their keep (chapter 10).
4. **Money** - never `double`. Cents as `long`, or `BigDecimal` when rounding
   rules must be exact. `0.1 + 0.2` is not `0.3`, and a payment system that
   believes it is will be off by fractions of a cent forever.
5. **Wrapper comparisons in tests** - `assertEquals` uses `equals`, but your
   own `if (count == expected)` on two `Integer`s passes at 127 and fails at
   128. Tests that only run on small fixtures hide this.
6. **Array and collection math** - `(min + max) / 2` for an average,
   `(end - start)` for a range, `char` scanning for "is this a digit". All
   integer division by default.
7. **API boundaries** - database columns and JSON numbers arrive as `long` or
   `double` and get narrowed into your domain types; every cast there is a
   decision about what happens at the limit.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `error: integer number too large` on `long x = 10_000_000_000;` | Unsuffixed integer literals are `int` and are range-checked at compile time | Write `10_000_000_000L` |
| `byte b = 128;` won't compile | The literal starts as an `int`; 128 exceeds the `byte` range | Use `127` or below, or accept `(byte) 128` wrapping to −128 |
| `float f = 3.14;` gives a lossy-conversion error | Every decimal literal is a `double` by default | `3.14f` (and `3.14d` is legal but redundant) |
| `5 / 2` prints `2`, or an average is always short | Integer division truncates toward zero when both operands are `int` | Make one operand floating point: `5 / 2.0`, `(min + max) / 2.0` |
| `Integer a = 128; Integer b = 128; a == b` is `false` | `==` compares references; only −128…127 are cached by `valueOf` | Compare with `equals()`, or unbox and compare `int`s |
| `NullPointerException` on a line that "just reads a field" | The field is an `Integer`/`String`, defaults to `null`, and unboxing or a call blows up | Initialize it, guard for `null`, or use a primitive field where `null` means nothing |
| `Integer.MAX_VALUE + 1` prints a negative number | Two's-complement arithmetic wraps silently instead of throwing | Check before you add, or use `Math.addExact` / `Math.multiplyExact` |
| `"total: " + 1 + 2` prints `total: 12` | `+` groups left to right, so the first operand being a `String` makes everything after it text | Parenthesize: `"total: " + (1 + 2)` |
| `0.1 + 0.2 == 0.3` is `false` | `double` is binary floating point (IEEE 754); 0.1 and 0.2 are not exact | Compare with an epsilon, or use exact types (`long` cents, `BigDecimal`) |
| `(int) 3.99` gives `3`, and `(byte) 300` gives `44` | Narrowing truncates decimals toward zero and wraps integers to the low bits | Round before casting (`Math.round`), and validate ranges before narrowing |

## Practice

Work these in one `Main.java`, breaking each one on purpose before fixing it.

1. Print the size and range of all eight primitives: `Integer.SIZE`,
   `Integer.MIN_VALUE`, `Long.MAX_VALUE`, `(int) Character.MAX_VALUE`,
   `Double.MIN_VALUE`. **Observe:** `Double.MIN_VALUE` is the smallest
   *positive* value (4.9E-324), not the most negative - a classic
   misunderstanding of that constant.
2. Trigger all three literal errors from §2.2 one at a time - the oversized
   `long`, `byte b = 128`, `float f = 3.14` - then fix each and print the
   values. **Observe:** the compiler's message names the conversion, and the
   fixed `(byte) 128` prints `-128`.
3. Overflow on purpose: print `Integer.MAX_VALUE + 1`,
   `Integer.MIN_VALUE - 1`, and `(byte) 300`. Then swap the `+` for
   `Math.addExact` and read the exception. **Observe:** wrap-around is silent,
   and the exact helpers are not.
4. Integer division lab: print `5 / 2`, `-5 / 2`, `5 % 2`, `-5 % 2`, then
   compute the average of `3` and `4` both ways. **Observe:** division
   truncates toward zero, remainders follow the dividend's sign, and only one
   floating-point operand fixes the average.
5. Autoboxing trap: compare `Integer` values with `==` at 127, 128, and
   200, then repeat with `equals`. Set `Integer n = null;` and unbox it.
   **Observe:** `==` flips between `true` and `false` purely on the value's
   size, and the `null` unboxing throws `NullPointerException` at the unbox
   line.
6. Concatenation order: print `"total: " + 1 + 2`, `1 + 2 + " items"`, and
   `"total: " + (1 + 2)`. Then convert a string with `Integer.parseInt` and
   add it to a `double` from `Double.parseDouble`. **Observe:** `+` groups
   left to right, and parsed text re-enters the promotion rules as a normal
   number.
7. Read two `int` values from `args`, compute their average and sum as a
   `double`, and print them with `System.out.printf`. **Observe:** parsing is
   where text becomes types, and `printf`'s format string (`%d`, `%f`) is the
   mirror image of that conversion.

## Questions

1. Name Java's eight primitive types, and say what a primitive variable holds
   compared with a reference variable.
2. Why does `byte b = 128;` fail to compile while `byte b = 127;` succeeds,
   and what does `(byte) 128` evaluate to?
3. What is wrong with `long x = 10_000_000_000;`, what error do you get, and
   what is the fix?
4. What is autoboxing, and why does `Integer a = 127; Integer b = 127;
   a == b` print `true` while the same code with `128` prints `false`?
5. What is the difference between widening and narrowing conversion? Which
   one needs a cast, and what does `(int) 3.99` give you?
6. What does `1 + 2.0` evaluate to, what type is the result, and why?
7. What is wrong with `int avg = (min + max) / 2;` as an average, and what
   does `5 / 2` print?

## Answers

1. **`byte`, `short`, `int`, `long`, `float`, `double`, `char`, `boolean`.**
   A primitive variable holds the value itself, inline - `int x = 5` puts `5`
   in `x`. A reference variable holds a handle to an object stored elsewhere:
   `String s = "hi"` puts an arrow in `s`, and copying `s` copies the arrow,
   not the text.

2. **The literal starts life as an `int`, and the compiler range-checks
   constants assigned to narrower types.** 127 fits in a `byte`'s −128…127
   range; 128 does not, so you get `possible lossy conversion from int to
   byte`. `(byte) 128` compiles because an explicit cast takes responsibility,
   and it wraps: `128 − 256 = −128`.

3. **The literal has no `L` suffix, so it is an `int` literal, and it exceeds
   `Integer.MAX_VALUE`** - the compiler rejects it with `error: integer number
   too large` before anything runs. Fix: `long x = 10_000_000_000L;`.

4. **Autoboxing converts a primitive to its wrapper object (`int` →
   `Integer`) automatically when an object is required, and unboxes in the
   reverse direction.** `==` on two `Integer`s compares *references*.
   `Integer.valueOf` caches −128…127, so both `127`s are literally the same
   object (`true`), while `128` is not cached and the two boxes are different
   objects (`false`) even though their values match. Use `equals()`:

   ```java
   Integer c = 128, d = 128;
   System.out.println(c == d);        // Output: false
   System.out.println(c.equals(d));   // Output: true
   ```

5. **Widening converts to a wider type implicitly** (`int` → `long` →
   `double`, `char` → `int`); no cast, no warning. **Narrowing goes the other
   way and always needs an explicit cast**, because data can be lost:
   `(int) 3.99` truncates toward zero and gives `3`, `(byte) 300` wraps to
   `44`, and `(int) 1e10` - too large for `int` - saturates at
   `Integer.MAX_VALUE` (`2147483647`).

6. **`3.0`, type `double`.** Binary numeric promotion converts the narrower
   operand to the wider one, so the `int` `1` becomes `1.0` and the addition
   runs in `double`. That's why the result prints with a `.0` - the operation's
   type is decided before the math happens. The same rule makes `5 / 2.0` give
   `2.5`.

7. **Both operands are `int`, so the division is integer division** - it
   truncates toward zero, so `5 / 2` prints `2` and `(min + max) / 2` loses
   the `.5` whenever the sum is odd (the average of 3 and 4 prints `3`).
   Fix: make one operand floating point - `(min + max) / 2.0` - and the whole
   expression promotes to `double`.

## What you know now

- The eight primitive types, their sizes and ranges, and why a primitive
  stores its value inline instead of being an object.
- How literals are typed (no suffix = `int`, decimal point = `double`), why
  `10_000_000_000L`, `3.14f`, and `byte b = 127` are the fixes, and how
  arithmetic wraps silently at runtime.
- The declaration rules: locals must be assigned before use, scope ends at
  the closing brace, locals can't shadow locals, `final` freezes the binding.
- Values versus references: copying a primitive copies the value, copying an
  object copies the handle, and `null` is the handle with nothing behind it.
- `String` as a reference type - immutability, why `"total: " + 1 + 2` gives
  `total: 12`, and where text becomes numbers again through parsing.
- Autoboxing and the wrapper cache: why `==` is `true` at 127 and `false` at
  128, plus the allocation and `null` costs of primitives pretending to be
  objects.
- Widening (implicit) versus narrowing (explicit): truncation, wrap-around,
  and the constant-fits exception to the casting rule.
- Binary numeric promotion - so you know exactly why `1 + 2.0` is `3.0`,
  `5 / 2` is `2`, and `'a' + 1` is `98`.
- Floating-point equality traps, and that `var` only changes what you type,
  never what the compiler checks.

Next: Operators and expressions - precedence, assignment, comparison, and the
boolean logic that sits on top of these types.
