---
layout: default
title: Arrays and strings
parent: Java
nav_order: 5
---

# Arrays and strings

Two data structures carry most of your data in Java: the **array**, a fixed
row of slots the JVM lays out one after another, and the **String**, an
immutable sequence of characters that looks boring until you learn how much
the language does behind your back with it. Both are simple enough to use
badly, and most first-year Java bugs are one of these two used slightly
wrong.

This chapter starts with arrays: creating them, reading `length` (the field -
not a method), looping over them, stacking them into jagged multi-dimensional
shapes, copying them, and the `java.util.Arrays` toolbox that handles the
boring parts. Then we move to strings, where the two questions that decide
whether you ship correct code live: *why are strings immutable*, and *what is
the difference between `==` and `.equals()`*.

We finish with the trap that shows up in every log-parsing program ever
written - string concatenation inside a loop - and its fix, `StringBuilder`.
By the end you will reach for arrays when you mean "fixed size", reach for a
list when you mean "grows" (see [chapter 10](10-collections-and-generics.md)),
and never compare two strings with `==` again.

## 5.1 Arrays: fixed rows of slots

An array is a fixed-length container of one type. You say how big it is once,
at creation, and after that the size never changes - no `add`, no `remove`,
no second chances:

```java
int[] scores = new int[5];        // create: 5 slots, all defaulted to 0
int[] primes = {2, 3, 5, 7};      // literal: size implied, 4 elements

scores[0] = 91;
scores[4] = 88;

System.out.println(scores.length);   // Output: 5
System.out.println(primes.length);   // Output: 4
```

**`length` is a field, with no parentheses.** `String` has a `length()`
*method*, with parentheses. That asymmetry exists because an array's length
is fixed at creation - there is nothing to compute - while a string's length
is a property of an object whose value was set by whoever built it. Every
developer coming from JavaScript or Python gets this backwards for a week
(`arr.length` in JS but `len(arr)` in Python - Java is the odd one out on
both counts). Write `scores.length()` and the compiler tells you immediately
and loudly.

Indices run from `0` to `length - 1`. The JVM bounds-checks every single
access, so a bad index throws instead of silently reading someone else's
memory:

```java
System.out.println(scores[5]);   // throws ArrayIndexOutOfBoundsException
```

That check is a branch on every read and write - the price you pay for never
getting silent memory corruption the way C programmers do. It is a good
trade.

**Two loops, two jobs:**

```java
for (int i = 0; i < primes.length; i++) {     // when you need the index
    System.out.println(primes[i] * 2);
}

for (int p : primes) {                        // enhanced for - just the values
    System.out.println(p * 2);
}
// Output: both loops print 4 6 10 14
```

The enhanced `for` is the read-only walk: no index, no off-by-one possible,
and assigning to `p` changes only the local copy - it does **not** write back
into the array. The moment you need the index, or need to write, use the
classic loop with `i++`.

Two habits worth building now: always compare with `< arr.length`, never
`<=` (the `<=` version runs one iteration too many and throws on the last
one), and know that `new int[0]` is legal and useful - an empty array makes
"no items" a real array instead of a `null` check.

## 5.2 Multi-dimensional arrays, jagged arrays, and defaults

A two-dimensional array in Java is **an array of arrays** - the outer array
holds references, each of which points at a row array that lives somewhere
else on the heap:

```java
int[][] grid = new int[3][4];                  // 3 rows, each with 4 columns
int[][] jagged = { {1, 2}, {3, 4, 5}, {6} };   // rows of different lengths
```

```
  grid ──▶ ┌─────┬─────┬─────┐     int[3] object: three references
           │ ref │ ref │ ref │
           └──┬──┴──┬──┴──┬──┘
              │     │     │
              ▼     ▼     ▼
          ┌──────┐┌──────┐┌──────┐    three separate int[4] objects
          │0 0 0 0││0 0 0 0││0 0 0 0│  (never one flat block of 12 ints)
          └──────┘└──────┘└──────┘

  jagged ──▶ ┌─────┬─────┬─────┐
             │ ref │ ref │ ref │
             └──┬──┴──┬──┴──┬──┘
                ▼     ▼     ▼
            ┌─────┐┌───────┐┌───┐
            │1  2 ││3  4  5││6  │       rows are just arrays - any length
            └─────┘└───────┘└───┘
```

Because rows are independent objects, they can have different lengths -
"jagged" is the normal case, not an exotic one. It also means `grid.length`
is 3 (the row count) while `grid[0].length` is 4 (the columns of that row),
and it means `new int[3][]` - outer array only - is legal, but touching
`grid[0][0]` before assigning a row throws `NullPointerException`.

**Array elements come pre-filled with defaults.** The JVM guarantees it, so
you can never read an uninitialized slot (and never read leftover bytes from
a previous program, which was a real security hole in older languages):

| Element type | Default value |
|---|---|
| `int`, `short`, `byte`, `long` | `0` |
| `float`, `double` | `0.0` |
| `char` | `' '` (the zero character, code point 0) |
| `boolean` | `false` |
| any reference type | `null` |

That last row is where the defaults bite:

```java
String[] names = new String[3];   // {null, null, null} - NOT {"", "", ""}
System.out.println(names[0].length());   // throws NullPointerException
```

An array of primitives is ready to compute with. An array of objects is a
row of `null`s until you fill it.

## 5.3 Copying arrays and the `Arrays` toolbox

Assignment copies a **reference**, not the data - the single most common
array mistake:

```java
int[] a = {1, 2, 3};
int[] b = a;                          // b and a are the SAME array
b[0] = 99;
System.out.println(a[0]);             // Output: 99 - a changed too
```

To get an independent copy there are three tools, all standard:

```java
int[] a = {1, 2, 3};

int[] c = a.clone();                  // independent copy, same length
int[] d = Arrays.copyOf(a, 5);        // copy padded to 5: [1, 2, 3, 0, 0]
int[] e = new int[3];
System.arraycopy(a, 0, e, 0, 3);      // (src, srcPos, dest, destPos, length)
System.out.println(Arrays.toString(d));   // Output: [1, 2, 3, 0, 0]
```

Pick by intent: `clone` for "same thing, new identity"; `copyOf` when you
want to **resize** (grow with defaults, or truncate); `System.arraycopy` when
you are moving part of one array into another you already own - it is the
fastest of the three and the one collections code uses internally.

`java.util.Arrays` is the toolbox for everything else:

```java
int[] x = {5, 2, 9, 1};
Arrays.sort(x);
System.out.println(Arrays.toString(x));    // Output: [1, 2, 5, 9]
Arrays.fill(x, 7);
System.out.println(Arrays.toString(x));    // Output: [7, 7, 7, 7]

int[] y = {1, 2, 5, 9};
System.out.println(Arrays.equals(x, y));        // Output: false
System.out.println(Arrays.binarySearch(y, 5));   // Output: 2
```

Four details worth knowing:

- **`toString` is how you print an array.** Printing the array variable
  directly gives you `[I@1b6d3586` - the type name and identity hash - the
  first confusing output every beginner meets.
- **`binarySearch` only works on a sorted array.** Feed it unsorted data and
  it returns garbage - usually a negative insertion point, with no
  complaint.
- **`equals` compares lengths, then elements.** For arrays of arrays you
  need `deepEquals`, because `equals` on the inner arrays compares
  references.
- **Sorting objects is stable** - equal elements keep their relative order
  (Java uses TimSort), so sorting by one field after sorting by another
  gives you a composite sort for free.

## 5.4 Arrays versus lists (a preview of chapter 10)

Arrays are fixed-size and **covariant**: `String[]` *is an* `Object[]`,
which sounds convenient and is actually a hole in the type system:

```java
String[] names = {"alice", "bob"};
Object[] refs = names;        // legal at compile time
refs[0] = 42;                 // compiles fine...
// Output: throws ArrayStoreException at runtime
```

The compiler lets it through because arrays are real runtime types; the JVM
catches it at the moment of the write. Generics closed this hole by refusing
it at compile time instead - `List<String>` will simply not accept an
`Integer`, and there is no runtime surprise.

So the practical rule: **fixed size, possibly primitive, known at creation**
- use an array. **Grows, gets sorted and filtered, passed around as a
collection** - use a `List`. The `int[]` vs `List<Integer` question is a
separate one (boxing costs memory and speed for primitive-heavy data). The
whole collection family - `List`, `Set`, `Map`, iterators, generics - is
[chapter 10](10-collections-and-generics.md).

## 5.5 Strings are immutable - on purpose

A `String` never changes. Every method that looks like it modifies a string
returns a **new** string and leaves the original alone:

```java
String s = "hello";
String t = s.toUpperCase();
System.out.println(s);   // Output: hello - unchanged
System.out.println(t);   // Output: HELLO - a different object
```

This surprises people coming from languages with mutable strings, and it is
deliberate. Three reasons:

1. **Caching.** String literals live in the *string pool*, one shared copy.
   If a string could be edited, changing your copy would silently change
   everyone else's - and any cached hash code (strings are keys in maps all
   day) would go stale the moment someone mutated one.
2. **Safety.** Strings are handed everywhere: file paths, class names, SQL
   fragments, URLs passed to code you did not write. An immutable string
   cannot be altered in flight by a method three calls downstream. Nothing
   "fixes" your path while you are still using it.
3. **Threads.** An object nobody can change needs no locking. Strings cross
   thread boundaries freely, which is part of what lets the JVM trust them
   without synchronization (see
   [chapter 16](16-jvm-memory-and-performance.md)).

**The string pool and interning.** Literals are interned - the JVM keeps one
copy per distinct value - while `new String(...)` allocates a fresh object
outside the pool:

```java
String a = "hi";
String b = "hi";
String c = new String("hi");

System.out.println(a == b);              // Output: true   (same pooled object)
System.out.println(a == c);              // Output: false  (different objects)
System.out.println(a.equals(c));         // Output: true   (same characters)
System.out.println(a == c.intern());     // Output: true   (intern() finds the pool copy)
```

**`==` compares references; `.equals()` compares content.** That is the
interview classic, and it is not trivia - it is a real bug source. `==` asks
*"are these the same object?"*, `equals` asks *"do these hold the same
characters?"*. For strings you almost always want the second question.

The trap is that `==` often works by accident: two literals point at the
same pooled object, so small programs pass. Then one string arrives from
`substring`, concatenation, a file, or user input - any path that builds a
new object - and `==` flips to `false` while the strings still look
identical. Compare strings with `equals`, every time, no exceptions.

## 5.6 The string methods you actually use

```java
String s = "Hello, World";

System.out.println(s.charAt(0));          // Output: H
System.out.println(s.substring(0, 5));    // Output: Hello   [from, until)
System.out.println(s.indexOf("World"));   // Output: 7
System.out.println(s.indexOf("z"));       // Output: -1      (not found)
System.out.println(s.replace("l", "L"));  // Output: HeLLo, WorLd
System.out.println(s.toUpperCase());      // Output: HELLO, WORLD

String[] parts = "2026-12-23".split("-");
System.out.println(parts[1]);             // Output: 12
```

Each one hides a gotcha:

- **`substring(from, to)` is end-exclusive** - `to` is the index *after* the
  last character, so the result is `to - from` characters long. Every
  off-by-one in string code comes from this convention.
- **`indexOf` returns `-1`**, not an exception, when nothing matches. Check
  for `-1`; never assume a match.
- **`split` takes a regular expression.** `split(".")` splits on *every
  character* because `.` means "any char" in regex - the classic
  empty-result surprise. For a literal dot, `split("\\.")`.
- **`replace` is literal, `replaceAll` is regex.** `replace("l", "L")`
  replaces every literal `l`; no patterns involved.
- **`charAt` counts UTF-16 units**, not visible characters - see 5.8 before
  you slice text that might contain emoji.

**Comparing strings** - three methods, three questions:

```java
String a = "apple";
String b = "banana";

System.out.println(a.equals(b));                     // Output: false
System.out.println("Java".equalsIgnoreCase("java")); // Output: true
System.out.println(a.compareTo(b));                  // Output: -1
```

`equals` is the everyday answer. `equalsIgnoreCase` is for user input where
case is noise (usernames, yes/no prompts). `compareTo` returns a negative
number, zero, or a positive number - that is all you may rely on, since the
exact value is an implementation detail. It is what `String` implements from
`Comparable`, and what `Arrays.sort` uses to sort strings in natural order:

```java
String[] names = {"pear", "apple", "fig"};
Arrays.sort(names);
System.out.println(Arrays.toString(names));   // Output: [apple, fig, pear]
```

## 5.7 Concatenating in a loop is O(n²) - use `StringBuilder`

Because strings are immutable, `log += x` cannot extend the existing string.
It allocates a new one and copies everything already there:

```java
String log = "";
for (int i = 0; i < 100_000; i++) {
    log += i + ",";     // each pass copies everything built so far
}
```

Iteration 1 copies a couple of chars, iteration 2 copies a few more, and so
on: about `n² / 2` characters copied - billions for a 100k loop - plus
100,000 throwaway string objects for the collector to chase
([chapter 16](16-jvm-memory-and-performance.md) explains what that costs).

Here is the part that surprises people: `javac` *does* rewrite simple `+`
concatenation into a `StringBuilder` behind your scenes - but it cannot do
that across loop iterations, because `log` has to be a `String` at the end
of each pass. So the builder is created, used, and thrown away every
iteration, and the copying comes back. Inside a loop, you write the builder
yourself:

```java
StringBuilder sb = new StringBuilder(64);   // capacity hint, grows as needed

for (int i = 0; i < 5; i++) {
    sb.append(i).append(',');
}
sb.insert(0, "ids: ");
sb.delete(sb.length() - 1, sb.length());   // drop the trailing comma

System.out.println(sb.toString());         // Output: ids: 0,1,2,3,4
System.out.println(sb);                    // Output: ids: 0,1,2,3,4
```

The API is four calls: `append` (returns the builder itself, so you can
chain), `insert(index, value)`, `delete(from, to)` - end-exclusive like
`substring` - and `toString` when you need the immutable `String` at the
end. Printing the builder directly works too, because `println` calls
`toString` for you.

Rule of thumb: one or two `+`s at the end of a method is fine and readable -
the compiler handles it. Any concatenation inside a loop or a hot path gets
a `StringBuilder`. (`StringBuffer` is the synchronized version from the
pre-generics era; you want `StringBuilder` unless two threads are genuinely
appending to the same buffer - see [chapter 13](13-concurrency.md).)

## 5.8 Text blocks, `char` arithmetic, and Unicode

**Text blocks** (Java 15+) end the era of `\n` escaping for anything
multi-line:

```java
String html = """
        <html>
          <body>hello</body>
        </html>
        """;
```

The closing `"""` marks the indentation that gets stripped from every line,
and the embedded newlines are real. SQL, JSON, HTML, and error messages all
read better this way. The full rules - plus `format`, `formatted`, and
switch expressions - are in [chapter 14](14-modern-java-features.md).

**`char` is a small integer.** That is not a metaphor; character literals
are numbers, and arithmetic on them works:

```java
char c = 'a';
System.out.println(c + 1);            // Output: 98 - promoted to int
System.out.println((char) (c + 1));   // Output: b - cast it back
System.out.println('Z' - 'A');        // Output: 25 - distance between chars
System.out.println(Character.isDigit('7'));   // Output: true
```

This is how Caesar ciphers, character rotation, and "is this a digit"
checks work: `'0' <= c && c <= '9'` tells you whether a `char` is a digit
without parsing anything. Watch the promotions - `c + 1` is an `int`, so
printing it gives `98`, and assigning it back needs an explicit `(char)`
cast.

**Unicode, one honest line:** a Java `char` is a UTF-16 *code unit*, so
characters outside the basic plane - most emoji, some CJK extensions - take
*two* `char`s (a surrogate pair), which means `"😀".length()` is `2` and
`s.charAt(i)` can hand you half an emoji. For plain English and numbers you
can ignore this; for user-facing text with emoji, iterate `s.codePoints()`
instead of raw `char`s, or you will slice a smiley in half and spend an
afternoon on it.

## Where this shows up in real projects

1. **Reading a file into lines** - `Files.readAllLines(path)` returns a
   `List<String>`, and the first thing you do is loop it with an index or an
   enhanced `for`.
2. **Building CSV or log output** - a `StringBuilder` in a loop over rows.
   The `+=` version works right up until the table has 50,000 rows and the
   response time falls off a cliff.
3. **Parsing delimited records** - `split(",")` or `split("\\|")` on every
   line of an upload file, then `Integer.parseInt(parts[2])`.
4. **Lookups in sorted data** - sort once with `Arrays.sort`, then answer
   questions with `Arrays.binarySearch` instead of scanning.
5. **Matrices and grids** - game boards, image pixel buffers, and
   spreadsheet-style data are `int[][]`, with jagged rows more often than
   not.
6. **Map keys made of strings** - `HashMap` lookups depend on string
   immutability and precomputed hash codes; a mutable string would make keys
   vanish the moment they changed.
7. **Configuration and paths** - immutability is what lets a thousand
   methods pass a path around without defending against it being changed
   mid-flight.
8. **User input comparison** - `equalsIgnoreCase` on yes/no and menu
   choices, `compareTo` anywhere you sort names, codes, or timestamps.
9. **`char` scanning** - validating that a "zip code" field is all digits,
   or reading a fixed-width record one character at a time.

## Common mistakes

| Symptom | Why it happens | Fix |
|---|---|---|
| Editing one array changes another | `b = a` copied the reference, not the elements | `b = a.clone()` or `Arrays.copyOf(a, a.length)` |
| `ArrayIndexOutOfBoundsException` on the last element | Loop written as `i <= arr.length` | `i < arr.length` - valid indices stop at `length - 1` |
| `NullPointerException` on a fresh object array | `new String[n]` fills slots with `null`, not `""` | Fill it (`Arrays.fill(names, "")`) or check for `null` first |
| `scores.length()` does not compile | `length` is a field on arrays; `length()` is a method on `String` | `arr.length`, `str.length()` |
| `split(".")` returns an empty result | `split` takes a regex, and `.` means "any character" | `split("\\.")` for a literal dot |
| `==` says two identical strings are different | `==` compares references; pooled literals fooled you once | `a.equals(b)` (or `equalsIgnoreCase` for user input) |
| A concatenating loop gets slower as data grows | Immutable strings make `+=` copy everything - O(n²) | One `StringBuilder` outside the loop, `append` inside |
| Printing an array shows `[I@1b6d3586` | That is the default `toString` - type name plus identity hash | `Arrays.toString(arr)` (`deepToString` for nested) |
| `binarySearch` returns a wrong index | The array is not sorted, or changed after sorting | Sort first, search only what you sorted |
| Emoji come out mangled after `charAt` | A `char` is a UTF-16 code unit; emoji need two | Iterate `codePoints()`, avoid slicing by raw `char` |

## Practice

1. Write a program that creates an `int[5]`, fills it, prints it with
   `Arrays.toString`, sorts it, and prints it again. Then type
   `arr.length()` and read the compiler's complaint.
   **Observe:** the unsorted and sorted prints differ, and the compiler
   points at `length` - arrays expose a field, not a method.
2. Build a jagged array of three rows with lengths 2, 4, and 1; print each
   row's `length` and `grid.length`. Then start from `new int[3][]` with no
   rows assigned and touch `grid[0][0]`.
   **Observe:** the outer length is the row count, each row reports its own
   length, and an unassigned row throws `NullPointerException` on contact.
3. Copy an array three ways - `clone`, `Arrays.copyOf`,
   `System.arraycopy` - then mutate the original and print all four arrays.
   **Observe:** only the `b = a` reference copy tracks the original; the
   three real copies stay intact.
4. Time the O(n²) concatenation: `log += i` over 100,000 iterations, then
   the `StringBuilder` equivalent. **Observe:** the string version takes
   dramatically longer and floods the heap with garbage; the builder version
   stays flat and fast.
5. Take `"  Hello, World  "`, `trim` it, `split` it on `", "`, print
   `parts[1].toUpperCase()`, then `replace("o", "0")`. Finally try
   `split(". ")` and work out why the result is not what you expected.
   **Observe:** `substring`/`split` boundaries are end-exclusive, and the
   regex version of `split` treats `.` as "any character".
6. Prove `==` vs `equals`: compare two literals, a literal against
   `new String(...)`, and a literal against `substring(0)` of a longer
   string. **Observe:** literals match with `==`, constructed strings do
   not, and `equals` returns `true` in every case.
7. Write a Caesar cipher: shift each `char` of a message by 3 using
   arithmetic and a `(char)` cast, then decode by shifting back.
   **Observe:** `'a' + 3` prints as a number until you cast it, and
   `'z' + 3` lands outside the lowercase range unless you wrap it.

## Questions

1. What is the difference between `arr.length` and `str.length()`, and why
   does one need parentheses?
2. What does `b = a` do for two arrays, and how do you make an independent
   copy?
3. What are the default values for `int[]`, `boolean[]`, and `String[]`,
   and why does the `String` case cause a `NullPointerException`?
4. Name the three standard ways to copy part or all of an array, and one
   situation where each is the right choice.
5. Why do two identical strings sometimes compare unequal with `==` and
   equal with `equals()`? Which should you use, and why does `==` ever seem
   to work?
6. Why is concatenating strings inside a loop O(n²), and what replaces it?
7. What does `substring(0, 5)` return for `"Hello, World"`, and what does
   `indexOf("z")` return when there is no `z`?
8. Why does `split(".")` not do what it looks like it does?

## Answers

1. **`length` is a final field on the array; `length()` is a method on
   `String`.** An array's size is fixed at creation, so there is nothing to
   compute - it is data, not behavior. A string's length belongs to an
   object some other code built:

   ```java
   int[] a = {1, 2, 3};
   String s = "abc";
   System.out.println(a.length);     // Output: 3
   System.out.println(s.length());   // Output: 3
   ```

2. **It copies the reference.** Both variables point at one array object,
   so writing through either changes both. Real copies: `a.clone()`,
   `Arrays.copyOf(a, a.length)`, or `System.arraycopy` into a pre-allocated
   array:

   ```java
   int[] a = {1, 2};
   int[] b = a;
   int[] c = a.clone();
   b[0] = 9;
   System.out.println(a[0]);   // Output: 9  - same object as b
   System.out.println(c[0]);   // Output: 1  - independent
   ```

3. **Primitives get zero (`0`, `0.0`, `'\u0000'`, `false`); references get
   `null`.** The JVM fills allocated memory with zeroes for safety, so
   primitives are usable immediately - but a `String` slot starts as `null`,
   and calling a method on it throws:

   ```java
   String[] names = new String[3];
   System.out.println(names[0] == null);   // Output: true
   ```

4. **`clone`** for "same array, new identity"; **`Arrays.copyOf`** when you
   want to grow or truncate in one step (padding with defaults);
   **`System.arraycopy`** when copying a range between arrays you already
   own - the fastest option, and what library code uses:

   ```java
   int[] a = {1, 2, 3};
   int[] grown = Arrays.copyOf(a, 5);        // [1, 2, 3, 0, 0]
   int[] range = new int[2];
   System.arraycopy(a, 1, range, 0, 2);      // copies {2, 3}
   ```

5. **`==` compares references, `equals` compares characters.** Literals are
   interned - one pooled object - so `==` works until a string is built at
   runtime (`substring`, concatenation, input), which allocates a new
   object. Use `equals`:

   ```java
   String a = "hi";
   String b = new String("hi");
   System.out.println(a == b);        // Output: false - two objects
   System.out.println(a.equals(b));   // Output: true  - same content
   ```

6. **Because strings are immutable, `+=` allocates a new string and copies
   everything built so far on every iteration** - 1 + 2 + ... + n copies,
   which grows with the square of the input. Replace it with one
   `StringBuilder` that grows in place:

   ```java
   StringBuilder sb = new StringBuilder();
   for (int i = 0; i < 3; i++) sb.append(i).append(',');
   sb.delete(sb.length() - 1, sb.length());
   System.out.println(sb);   // Output: 0,1,2
   ```

7. **`substring(0, 5)` returns `"Hello"`** - start inclusive, end
   exclusive, so the result is `5 - 0` characters. **`indexOf` returns
   `-1`** when the argument is not found; it never throws:

   ```java
   String s = "Hello, World";
   System.out.println(s.substring(0, 5));   // Output: Hello
   System.out.println(s.indexOf("z"));      // Output: -1
   ```

8. **Because `split` takes a regular expression**, and `.` is regex for
   "any character" - so it splits between every character, and a zero-width
   split yields an empty result array. The literal version escapes the dot:

   ```java
   System.out.println("a.b".split(".").length);    // Output: 0 (wrong tool)
   System.out.println("a.b".split("\\.").length);  // Output: 2
   ```

## What you know now

- Arrays: creation, zero-based indexing, `length` as a field, the classic
  and enhanced `for` loops, and the bounds checks that make bad indices
  loud.
- Multi-dimensional arrays as arrays of arrays - jagged rows, the memory
  picture, and the default values (`0` / `false` / `null`) that fill them.
- Copying with `clone`, `Arrays.copyOf`, and `System.arraycopy`, plus the
  `Arrays` toolbox: `sort`, `binarySearch`, `fill`, `toString`, `equals`.
- Why arrays and `List` are different animals (covariance,
  `ArrayStoreException`) - and where
  [chapter 10](10-collections-and-generics.md) picks up.
- `String` immutability and the three reasons behind it (caching, safety,
  threads), the string pool, interning, and `==` vs `equals` for good.
- The everyday string methods with their hidden rules, and `compareTo` as
  the sort-order comparison.
- Why loop concatenation is O(n²) and how `StringBuilder` fixes it.

Next: [Objects and classes](06-objects-and-classes.md) - fields, methods,
constructors, and the encapsulation habits that make objects trustworthy.
