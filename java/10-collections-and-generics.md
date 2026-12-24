---
layout: default
title: Collections and generics
parent: Java
nav_order: 10
---

# Collections and generics

You already know arrays: fixed size, index access, and a length you have to
manage yourself. The collections library is the answer to every limitation
they have - lists that grow, sets that refuse duplicates, maps that look things
up by key - and it is the code you will type more than any other. The catch is
that it's a *family* of interfaces with a dozen implementations, and picking
the wrong one is a performance bug that compiles happily.

This chapter walks the hierarchy top to bottom: `Collection` splits into
`List`, `Set`, and `Queue`, while `Map` sits beside it (it never joined the
family - you'll see why). For each branch we pick the implementation you should
actually reach for and name the operation costs that decide it. Then the part
that makes the whole library type-safe: generics - what they check, what
erasure throws away, and how wildcards let you write one method that accepts
`List<Integer>` *and* `List<Double>`.

Two things close the chapter. First, the rules for mutating a collection while
iterating it (the `ConcurrentModificationException` you will meet in your
first week). Second, a decision table you can keep next to your monitor: given
what the problem needs, which collection wins.

## 10.1 The hierarchy

```
Iterable                      ← has an iterator: usable in for-each
└── Collection
    ├── List       ordered by index, allows duplicates
    │   ├── ArrayList          ← the default
    │   └── LinkedList         ← rarely the right answer (see §10.2)
    ├── Set        no duplicates, no index
    │   ├── HashSet            ← unordered, fastest
    │   ├── LinkedHashSet      ← insertion order kept
    │   └── TreeSet            ← sorted (by Comparable/Comparator)
    ├── Queue      FIFO on one end
    │   ├── ArrayDeque         ← the default for queues AND stacks
    │   └── PriorityQueue      ← ordered by priority, not insertion
    └── Deque     double-ended: push/pop at both ends
        └── ArrayDeque

Map                              ← NOT a Collection: key → value, separate hierarchy
    ├── HashMap                 ← unordered, fastest
    ├── LinkedHashMap           ← insertion (or access) order kept
    └── TreeMap                 ← keys sorted
```

Two structural facts to burn in now:

- **`Map` does not extend `Collection`.** It couldn't sensibly: every
  `Collection` method deals in single elements, a `Map` deals in key-value
  pairs. The bridge is `map.entrySet()`, `keySet()`, and `values()`, which do
  give you `Collection` views.
- **You program to the interface, not the class.** `List<String> names = new
  ArrayList<>();` - the left side is the contract you use, the right side is
  the current choice. Swapping `ArrayList` for `LinkedList` later touches one
  line (§10.2 will argue you shouldn't need to).

`Iterable` at the root is why every one of these works in a for-each loop: it
promises exactly one method, `iterator()`, and that's the entire protocol
(§10.9).

## 10.2 `List`: `ArrayList` vs `LinkedList`

A `List` is what you picture: ordered, indexed, duplicates allowed, `get(i)`
and `add(x)`.

```java
List<String> names = new ArrayList<>();
names.add("ada");
names.add("grace");
names.add("linus");

names.get(1);           // "grace"  — O(1)
names.add(1, "ken");    // inserts between ada and grace — O(n): shifts the tail
names.remove(0);        // O(n): shifts everything left
```

The two implementations differ in *how*, and the costs decide everything:

| Operation | `ArrayList` | `LinkedList` |
| --- | --- | --- |
| `get(i)` / `set(i, x)` | **O(1)** | O(n) - must walk from the head |
| `add(x)` at the end | **amortized O(1)** (§10.6) | O(1) - but allocates a node |
| `add(i, x)` / `remove(i)` in the middle | O(n) - array shift | O(1) *if you hold the position* |
| memory | one contiguous array, slack included | one object per element + two pointers |
| cache behavior | contiguous - fast in practice | pointer chasing - slow in practice |

So `LinkedList` wins only when you insert and remove *at a known position in
the middle, constantly, and never read by index*. That combination is rarer
than you'd think - and when you do hit it, the correct answer is usually "use
an `Iterator` to do the removal" (§10.5) or a different data structure
altogether. Decades of benchmarks agree: for the other cases `ArrayList` wins,
often by a lot, because contiguous memory beats pointer chasing even when the
big-O looks tied.

**Reach for `ArrayList` by default.** Consider `LinkedList` only if you've
measured a middle-insert workload and it showed up in the profile. And never
use `Vector`/`Stack` - they're the synchronized 1998 versions; `ArrayDeque` is
the stack and queue you want.

## 10.3 `Set`: three implementations, one contract

A `Set` refuses duplicates: `add` returns `false` if the element is already
there. The contract is identical across implementations; only ordering and
lookup cost change:

```java
Set<String> a = new HashSet<>(List.of("pear", "fig", "fig"));
System.out.println(a.size());        // 2 — the duplicate fig never made it in
```

| | `HashSet` | `LinkedHashSet` | `TreeSet` |
| --- | --- | --- | --- |
| Order | none (hash order) | **insertion order** | **sorted** (natural or comparator) |
| `add`/`contains`/`remove` | O(1) average | O(1) average | O(log n) |
| Needs | `hashCode`+`equals` | same | `Comparable` or a `Comparator` |

Pick by what you need to *do* with it:

- **Just "does it contain X" and no dups** → `HashSet`. This is the default.
- **Need to iterate in the order things arrived** (dedup while preserving
  input order) → `LinkedHashSet`.
- **Need "first element ≤ x", a range, or min/max** → `TreeSet`, which is a
  `NavigableSet` and adds `first()`, `last()`, `ceiling(x)`, `subSet(a, b)`.

One `TreeSet` gotcha worth the space: it orders by `compareTo` (or the
`Comparator` you passed), **not** by `equals`. If two elements compare `0` but
aren't `equals`, the set treats them as the same element and drops one. Your
`compareTo` must agree with `equals` or you get mysterious "my element vanished"
bugs - the same contract problem as map keys in §10.4.

## 10.4 `Map`: the workhorse, and the contract that breaks it

A `Map` maps keys to values: one value per key, `put` replaces rather than
appends.

```java
Map<String, Integer> scores = new HashMap<>();
scores.put("ada", 97);
scores.put("grace", 91);

scores.get("ada");                 // 97  — O(1) average
scores.get("nope");                // null — O(1) average, and the classic
                                   // NPE source: unbox a missing key
scores.getOrDefault("nope", 0);    // 0 — say "missing" explicitly instead
```

`get`/`put`/`containsKey`/`remove` are **O(1) on average** for `HashMap` -
hash the key, jump to a bucket, compare. The three implementations:

| | `HashMap` | `LinkedHashMap` | `TreeMap` |
| --- | --- | --- | --- |
| Order | none | insertion order (or access order) | **keys sorted** |
| `get`/`put` | O(1) average | O(1) average | O(log n) |
| Extras | allows one `null` key | can evict least-recently-used | `firstKey()`, `higherKey()`, range views |

`HashMap` is the default. `LinkedHashMap` when iteration order must match
insertion (or, with `accessOrder=true`, when you're building an LRU cache).
`TreeMap` when you need sorted keys or range queries. Same rule as §10.2:
default, unless a requirement names something else.

**Now the contract that breaks it.** `HashMap` finds a key in two steps:
`hashCode()` picks the bucket, `equals()` confirms the match. Override only
one and the map stops working in ways that look like data loss:

```java
class User {
    String name;
    User(String name) { this.name = name; }
    // no equals(), no hashCode() — inherits Object's: identity, not value
}

Map<User, String> roles = new HashMap<>();
roles.put(new User("ada"), "admin");
roles.get(new User("ada"));   // null — a DIFFERENT object, different identity hash
```

Same `name`, different object → different bucket, `equals` never even runs.
Override **both**, always, together - which is exactly the `Object` contract
covered in [chapter 7](07-inheritance-and-polymorphism.md). If you use a record
or an enum as the key, you get correct `equals`/`hashCode` for free, and that's
a real reason to prefer records for map keys.

## 10.5 Iterating safely: the fail-fast rule

Remove elements from a list *while* looping over it and you get
`ConcurrentModificationException` - even on a single thread:

```java
List<String> names = new ArrayList<>(List.of("ada", "ken", "grace"));

for (String n : names) {
    if (n.equals("ken")) {
        names.remove(n);   // the list's structure changed under the iterator
    }
}
// Output: Exception in thread "main" java.util.ConcurrentModificationException
```

It's not a thread-safety warning (though it does catch real concurrent edits
too). The iterator records how many structural changes the list has had;
`remove` bumps that counter; on the next `hasNext()` the iterator notices the
mismatch and throws. **Fail-fast means "refuse to guess"** - the alternative
would be silently skipping elements.

Three correct ways to remove while iterating:

```java
// 1. let the iterator do it — its own remove() keeps the counter in sync
Iterator<String> it = names.iterator();
while (it.hasNext()) {
    if (it.next().startsWith("k")) it.remove();
}

// 2. the one-liner for "remove everything matching" — your default choice
names.removeIf(n -> n.startsWith("k"));

// 3. iterate backwards by index (only for a List)
for (int i = names.size() - 1; i >= 0; i--) {
    if (names.get(i).startsWith("k")) names.remove(i);
}
// Output: names = [ada, grace] in all three versions
```

Rules of the road: `removeIf` for filtering, `Iterator.remove` when the
condition is complex, backwards index loop only when you already think in
indices. And note `set(i, x)` is *not* a structural change - replacing an
element in place is allowed inside a for-each loop; adding or removing is not.
While you're here: iterators are also the safe place to *stop* - `it.remove()`
plus `break` beats hunting for the element twice.

## 10.6 How `ArrayList` grows (and why `add` is cheap)

An `ArrayList` is an array with a size counter. The array has a *capacity*,
the list has a *size*, and when `size == capacity` the next `add` must grow:

```
capacity 4, size 3:      [ada | ken | grace | _ ]

add("linus"):
  1. size == capacity → allocate a new array (default: 1.5 × old capacity)
  2. copy 3 elements across
  3. append, size = 4

capacity 6, size 4:      [ada | ken | grace | linus | _ | _ ]
```

Copies are O(n) - but they're *rare*. Amortized over many `add`s, each one
pays a fraction of a copy, so **`add` at the end is amortized O(1)**: the cost
spread across the whole sequence stays constant even though individual adds
occasionally spike. The 1.5× factor is the compromise: double the capacity
each time and you copy too rarely but waste up to half the array; grow by a
little and you copy too often. 1.5× threads that needle.

Two practical consequences:

```java
// you know roughly how many elements? say so — one allocation, zero copies
List<String> out = new ArrayList<>(expectedRows);

// a tight add-loop where profiling showed copying: pre-size there too
// Output: growth copies drop from O(log n) to 0
```

And one warning: `add` is only cheap *at the end*. Inserting at index 0 of a
100 000-element list shifts 100 000 elements - that's §10.2's O(n), and no
amount of capacity tuning fixes it.

## 10.7 Generics: checked before you run

Without generics, a list holds `Object` and every read is a cast you hope is
right:

```java
List raw = new ArrayList();
raw.add("ada");
String s = (String) raw.get(0);     // fine...
raw.add(42);
String t = (String) raw.get(1);     // ClassCastException — at runtime, far away
```

With generics the compiler does the checking where you can still fix it:

```java
List<String> names = new ArrayList<>();
names.add("ada");
names.add(42);        // does not compile: Integer cannot be converted to String
String s = names.get(0);   // no cast needed — the compiler inserts it for you
```

**Compile-time type safety, no manual casts, no runtime surprise three methods
away.** That's the whole pitch. `List<String>` and `List<Integer>` are
different *types* to the compiler even though they're the same class to the
JVM - because of **type erasure**.

At compile time the compiler checks every use against the type argument; then
it *erases* the parameter - `List<String>` becomes just `List` in the
bytecode, with casts inserted where reads happen. The type argument exists only
in the source. That's why you can't write:

```java
class Broken<T> {
    T value = new T();        // does not compile — erased: how big is the object?
    T[] arr = new T[10];      // does not compile — erased: what array class?
}
Object o = new ArrayList<String>();
if (o instanceof List<String>) { }   // does not compile — erased: nothing to check
```

`new T()` is impossible because *at runtime there is no `T`* - the compiler
would have to know the class, size, and constructor, and erasure removed all of
that. What's checked, and when:

| Checked | When | By whom |
| --- | --- | --- |
| `list.add(x)` fits the type argument | compile time | the compiler |
| `T` is a class with a no-arg constructor | compile time | the compiler - and it refuses |
| Element type inside a raw collection | runtime | a cast the compiler inserted, at the read |
| `instanceof List<String>` | never | erasure - only the raw type is checkable |

The practical rules: generics prevent *your* mistakes at compile time; they
cost you `new T()` and `instanceof <parameterized>`; and arrays plus generics
don't mix (arrays are covariant at runtime, generics aren't - which is why
`List<String>` and `List<Object>` are unrelated types).

## 10.8 Wildcards: PECS, generic methods, raw types

Sometimes you need one method that accepts *any* list of numbers, not just
`List<Integer>`:

```java
static double sum(List<? extends Number> nums) {   // List<Integer>, List<Double>...
    double total = 0;
    for (Number n : nums) total += n;              // reads are fine
    return total;
}
// Output (sum(List.of(1, 2.5))): 3.5
```

The two wildcards, in plain words:

- **`? extends T` - read-only producer.** You may `get` a `T` (actually some
  subclass), you may not `put` - the compiler can't know which subclass the
  list holds.
- **`? super T` - write-only consumer.** You may `put` a `T`, and `get`
  returns only `Object` - the list might hold `T`'s grandparent.

That's **PECS: Producer-Extends, Super-Consumer.** The thing you're reading
*from* is a producer → `extends`. The thing you're writing *to* is a consumer
→ `super`:

```java
static <T> void copy(List<? super T> dest, List<? extends T> src) {
    for (T t : src) dest.add(t);   // dest produces slots, src produces values
}
// Output: copy(List.of(1, 2), dest) fills dest with [1, 2] for dest as List<Number>
```

**Generic methods** carry their own type parameter, usually inferred from the
arguments - no `<T>` at the call site:

```java
static <T> T first(List<T> list) {
    if (list.isEmpty()) throw new NoSuchElementException("empty list");
    return list.get(0);
}
// Output (first(List.of("a", "b"))): "a" — T inferred as String
```

**Raw types** are the pre-generics leftovers: `List` with no argument. Avoid
them entirely - they disable checking, produce unchecked warnings, and let you
walk straight into §10.7's `ClassCastException`:

```java
List raw = new ArrayList<String>();
raw.add(42);                     // compiles! raw means "anything goes"
String s = (String) raw.get(0);  // runtime failure — the safety net was cut
```

One raw type you'll legitimately meet: `List<?>` ("some list, don't know or
care what") is *not* raw - it's a wildcard, fully type-safe for reading. Use
`?` when you mean "any", raw only when you're deliberately interfacing with
pre-generics code.

## 10.9 `Collections` utilities, the three roles, and choosing

The `Collections` class (plural - it's the toolbox, not the hierarchy) is worth
memorizing:

```java
List<String> names = new ArrayList<>(List.of("grace", "ada", "linus"));

Collections.sort(names);                          // natural order — mutates
names.sort(Comparator.reverseOrder());            // the modern spelling
// Output: [grace, linus, ada] → [ada, linus, graces] reversed... [linus, grace, ada]

List<String> fixed = List.copyOf(names);          // immutable copy — throws on add
List<String> view  = Collections.unmodifiableList(names);  // live view, read-only

Set<String> s = new TreeSet<>(Collections.reverseOrder());  // a descending set
// Output: first() now returns the largest element
```

Sort needs an order, and that's where the **three roles** come in - three
small interfaces, each answering a different question:

| Interface | Question it answers | Shape | Details |
| --- | --- | --- | --- |
| `Iterable<T>` | "can I loop over you?" | `iterator()` | powers every for-each (§10.1) |
| `Comparable<T>` | "how do *I* compare to another of my kind?" | `compareTo(o)` | the object's own natural order |
| `Comparator<T>` | "how do *these two* compare, per *my* rules?" | `compare(a, b)` | an external, swappable strategy |

`Comparable` lives on the class (`String`, `Integer`, your `Person` if it has a
natural order); `Comparator` is a separate object you hand to `sort` - which
is why one list can be sorted by name in one place and by age in another. The
full contract (`compareTo` consistency with `equals`, `Comparator` factory
methods like `comparing`, `thenComparing`) is in
[chapter 8](08-interfaces-and-composition.md) - the core here: `sort` needs
one of the two, and mixing them is how you get a list that sorts differently
depending on which method you called.

Finally, the decision table:

| You need | Reach for | Why |
| --- | --- | --- |
| Ordered elements, duplicates, by index | **`ArrayList`** | default; O(1) reads (§10.2) |
| Fast "contains?", no duplicates | **`HashSet`** | O(1) average membership |
| Dedup keeping input order | **`LinkedHashSet`** | insertion order + set semantics |
| Sorted unique elements, ranges | **`TreeSet`** | O(log n) + `NavigableSet` |
| Key → value lookup | **`HashMap`** | O(1) average (§10.4) |
| Keys sorted / range queries | **`TreeMap`** | O(log n) + sorted iteration |
| Insertion-ordered map (or LRU) | **`LinkedHashMap`** | order control, same speed |
| FIFO queue | **`ArrayDeque`** | array-backed, fast both ends |
| Stack / double-ended | **`ArrayDeque`** | beats the legacy `Stack` class |
| Pick next by priority, not arrival | **`PriorityQueue`** | heap, `poll()` returns smallest |
| Counting things | **`HashMap<K, Integer>`** or `EnumMap` | the counting idiom (see ch. 11) |
| Small, fixed, indexed data | **array** | zero overhead, no growth |

When in doubt: `ArrayList`, `HashMap`, `HashSet`. They're the right answer
most of the time, and the interfaces mean switching later is one line.

## Where this shows up in real projects

1. **Almost every method signature.** `List<Order>`, `Map<String, User>`,
   `Set<Permission>` - the interface-on-the-left habit from §10.1 is the house
   style of every Java codebase.
2. **Caching and dedup.** `HashSet` to drop duplicates from an id list,
   `LinkedHashMap` with access order as a hand-rolled LRU cache.
3. **Counting and grouping.** The `Map<K, Integer>` counting idiom, and
   `groupingBy` over a stream - the same map, built in one line
   ([chapter 11](11-lambdas-and-streams.md)).
4. **Configuration and JSON parsing** lands in `Map<String, Object>` or
   `TreeMap` when the API contract says keys come back sorted.
5. **Batch jobs** that filter a list while looping - `removeIf` from §10.5
   instead of the `ConcurrentModificationException` that sends you to the
   logs at 2 a.m.
6. **Domain objects used as map keys.** Any `HashMap<User, ...>` in the wild
   depends on §10.4's equals/hashCode contract - break it and entries
   evaporate.
7. **APIs that accept "any list of numbers".** `List<? extends Number>` from
   §10.8 shows up in every math, stats, or plotting utility.
8. **Sorted reports and leaderboards.** `TreeMap` for ordered keys,
   `sort` with a `Comparator` for ordered lists.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| `get(i)` on a list is mysteriously slow | It's a `LinkedList` - `get` walks from the head, O(n) | Use `ArrayList` (§10.2); reach for `LinkedList` only with a profile showing middle-insert churn |
| `ConcurrentModificationException` while removing in a for-each loop | Structural change behind the iterator's back - fail-fast by design | `removeIf`, `Iterator.remove`, or a backwards index loop (§10.5) |
| `map.get(key)` returns `null`, then NPE on unboxing to `int` | Missing key returned `null`, auto-unboxing can't make an `int` from it | `getOrDefault`, `containsKey`, or `Integer` (nullable) - say "missing" out loud |
| A map entry you just `put` can't be found | Key class overrides neither `equals` nor `hashCode` - identity wins | Override both together ([chapter 7](07-inheritance-and-polymorphism.md)); records give them free |
| An element vanishes from a `TreeSet` | `compareTo` returned `0` for non-equal elements - ordering by comparison, not `equals` | Make `compareTo` consistent with `equals`, or pass a `Comparator` |
| `ClassCastException` from a raw collection | Raw types skip all checking; the bad element surfaces at the read | Parameterize the type (`List<String>`), never use raw `List` |
| "Doesn't compile: can't `new T()`" | Type erasure - at runtime there's no `T` to construct | Pass a `Supplier<T>`, a `Class<T>`, or a factory method instead |
| `put` replaces a key you expected to append | `Map` semantics: one value per key | If you want multiples, `Map<K, List<V>>` and `add` to the list |
| Insert-at-index-0 on a big list is slow | Every element after the index shifts - O(n) per insert | Append (`add` at the end) or rebuild from the other end; §10.6 |
| `List.copyOf` / `unmodifiableList` throws on `add` | That's the point - they're read-only views or snapshots | If you need to mutate, keep the original `ArrayList` and copy only at boundaries |

## Practice

1. Build the same workload three ways - `ArrayList`, `LinkedList`, `TreeSet` -
   each with 100 000 `add`s plus 100 000 indexed `get`s. **Observe:**
   `ArrayList` wins the gets by a mile; `LinkedList` shows O(n) reads; the
   `TreeSet` costs more per insert but stays sorted.
2. Put a key class without `equals`/`hashCode` into a `HashMap`, `put` one
   instance, `get` with another equal-looking instance. **Observe:** `null`
   comes back. Add `equals`+`hashCode` (or switch to a record) and **Observe:**
   the same value now appears - the contract from §10.4 in one line of change.
3. Reproduce the `ConcurrentModificationException` from §10.5, then fix it
   three ways: `removeIf`, `Iterator.remove`, backwards loop. **Observe:** all
   three produce the same filtered list with no exception.
4. Write a raw `List`, `add` an `Integer`, read it as `String`. **Observe:** a
   `ClassCastException` at the read - then parameterize the list and **Observe:**
   the compiler blocks the mismatch instead.
5. Try `new T()` in a generic class, then `instanceof List<String>`.
   **Observe:** both are compile errors naming erasure - then fix the first
   with `T value = supplier.get()` and see it compile.
6. Pre-size an `ArrayList` with `new ArrayList<>(1_000_000)` and add a million
   elements; repeat without pre-sizing. **Observe:** the pre-sized version
   avoids the doubling/copying sequence of §10.6 (watch allocation in a
   profiler, or count via `capacity` tricks in a subclass).
7. Sort one list three ways: natural order, `Comparator.reverseOrder()`, and a
   custom `Comparator.comparing(Person::age)`. **Observe:** `Comparable` is
   the object's own order, `Comparator` swaps the rules without touching the
   class.

## Questions

1. Draw the collection hierarchy from memory. Where does `Map` sit, and why
   isn't it a `Collection`?
2. When does `LinkedList` actually beat `ArrayList`? Why does it lose even in
   cases where the big-O looks equal?
3. What are the ordering contracts of `HashSet`, `LinkedHashSet`, and
   `TreeSet`, and what must a `TreeSet` element provide?
4. Why does `map.get(new User("ada"))` return `null` after
   `put(new User("ada"), ...)` if `User` doesn't override `equals`? Name both
   methods the contract needs.
5. What triggers `ConcurrentModificationException` on a single thread, and
   what is "fail-fast" actually promising?
6. Why is `add` at the end of an `ArrayList` called *amortized* O(1)? What
   happens inside the array when capacity is exhausted?
7. Why can't you write `new T()` or `instanceof List<String>`? What is erasure
   and when does it happen?
8. State PECS, and say which wildcard fits `copy(dest, src)` and why.

## Answers

1. **`Iterable → Collection → List / Set / Queue / Deque`, with `Map` beside
   it, not under it.** `Collection` methods take single elements; `Map` works
   in key-value pairs, so it couldn't inherit them - it exposes `entrySet()`,
   `keySet()`, and `values()` as bridges instead.

   ```
   Iterable └── Collection
               ├── List    (ArrayList, LinkedList)
               ├── Set     (HashSet, LinkedHashSet, TreeSet)
               └── Queue/Deque (ArrayDeque, PriorityQueue)
   Map (HashMap, LinkedHashMap, TreeMap) — separate
   ```

2. **Only for repeated insert/remove at a known middle position while rarely
   reading by index** - and even then an `Iterator` on an `ArrayList` often
   ties it. It loses on `get(i)` (walks the chain, O(n)) because its elements
   are scattered nodes: pointer chasing and cache misses outweigh the saved
   array shift.

3. **`HashSet`: no order; `LinkedHashSet`: insertion order; `TreeSet`: sorted
   by natural order or a supplied `Comparator`.** A `TreeSet` element must
   implement `Comparable` (or you pass a `Comparator`), and its `compareTo`
   must agree with `equals` - otherwise elements comparing `0` are treated as
   duplicates and dropped.

   ```java
   Set<Integer> s = new TreeSet<>(List.of(3, 1, 2));
   // Output: [1, 2, 3] — iteration follows compareTo, not insertion
   ```

4. **`HashMap` uses `hashCode()` to pick a bucket and `equals()` to confirm
   the key.** Without overrides, `Object`'s versions use *identity*: the two
   `User` objects hash differently and are never `equals`, so the lookup lands
   in the wrong bucket (or fails the check). Override **both, together** -
   that's [chapter 7](07-inheritance-and-polymorphism.md)'s contract.

5. **A structural change (add/remove/clear) to the collection while an
   iterator over it is alive.** The iterator records the expected modification
   count; on the next step it sees the mismatch and throws rather than
   silently skipping elements - "fail-fast" means refuse to guess what the
   list now contains.

6. **Individual `add`s occasionally pay an O(n) copy when the backing array
   doubles (1.5×), but those spikes spread across all the cheap adds** - the
   average cost per `add` stays constant. When `size == capacity`, allocate a
   bigger array, copy, then append:

   ```java
   List<Integer> l = new ArrayList<>();
   for (int i = 0; i < 1_000_000; i++) l.add(i);
   // Output: ~30 doubling copies total — amortized O(1) per add
   ```

7. **Because of type erasure:** the compiler checks type arguments, then
   erases them - `List<String>` is just `List` in the bytecode. `new T()` is
   rejected because there's no `T` left to allocate (no class, no size), and
   `instanceof List<String>` is rejected because there's nothing at runtime to
   check against - only the raw type survives.

8. **PECS: Producer-Extends, Super-Consumer.** `copy` *produces* values from
   `src` (read-only → `List<? extends T>`) and *consumes* them into `dest`
   (write-only → `List<? super T>`):

   ```java
   static <T> void copy(List<? super T> dest, List<? extends T> src) {
       for (T t : src) dest.add(t);
   }
   // Output: copy(new ArrayList<Number>(), List.of(1, 2)) → dest = [1, 2]
   ```

## What you know now

- The collection hierarchy - `List`/`Set`/`Queue` under `Collection`, `Map`
  beside it - and the habit of coding to the interface.
- When `ArrayList` wins (almost always), what `LinkedList` would need to
  justify itself, and the cost table behind both.
- The three `Set`s and three `Map`s: ordering contracts, complexity, and the
  `TreeSet` `compareTo`-vs-`equals` trap.
- The `equals`/`hashCode` contract for map keys - why overriding one is worse
  than overriding neither.
- Safe mutation during iteration: fail-fast, `removeIf`, `Iterator.remove`.
- `ArrayList`'s growth and amortized O(1) `add`.
- Generics: compile-time checking, type erasure and its three consequences,
  PECS wildcards, generic methods, and why raw types are off-limits.
- `Collections` utilities and the `Iterable`/`Comparable`/`Comparator` roles -
  plus a decision table for picking a collection in one look.

Next: [Lambdas and streams](11-lambdas-and-streams.md) - functional interfaces,
method references, and the pipeline model that makes data transformation read
like a sentence.
