---
layout: default
title: I/O and persistence
parent: Java
nav_order: 12
---

# I/O and persistence

A program that only computes things in memory is a toy. Real programs read a
config file, parse a CSV someone dropped in a folder, write a report at 3 a.m.,
and save state so the next run picks up where this one stopped. All of that is
I/O, and Java gives you two eras of API for it: the classic `java.io` stream
classes that date back to 1996, and `java.nio.file` (usually called NIO.2) from
Java 7, which turned the common cases into one-liners.

You need both, and not for sentimental reasons. The stream family is the
vocabulary every library still speaks, and the concepts - buffering, encoding,
closing - are exactly what goes wrong in production. The `Files` utility is what
you should reach for first when the job is read a file, write a file, or copy a
file. This chapter teaches the old family for the ideas and the new one for the
daily work.

Then the harder half: choosing a format. Properties, JSON, Java's own
serialization - each has a place, and one of them has the reputation it
deserves. The chapter ends with a decision table so you pick once, on purpose.

## 12.1 Two families: bytes and characters

Java has two parallel stream hierarchies, and the split is not redundancy - it
is the encoding problem drawn as a class tree:

```
                 java.io - the stream family

   BYTES (no encoding - raw data)          CHARACTERS (decoded text)
   ─────────────────────────────           ──────────────────────────
   InputStream        OutputStream        Reader              Writer
   ├ FileInputStream  ├ FileOutputStream   ├ InputStreamReader ├ OutputStreamWriter
   ├ BufferedInputStm  ├ BufferedOutputStm  ├ BufferedReader     ├ PrintWriter
   ├ DataInputStream   ├ DataOutputStream   ├ FileReader         ├ FileWriter
   ├ ObjectInputStream ├ ObjectOutputStm    ├ StringReader       └ StringWriter
   └ Socket input      └ Socket output      └ StringReader of a stream
                            ▲
                    InputStreamReader / OutputStreamWriter
                    are the BRIDGES: bytes in, chars out (and back),
                    given a Charset to decode with
```

The rule that decides which family you want: **bytes are bytes, text needs an
encoding.** A PNG has no character set - feeding it through a `Reader` would
reinterpret its bytes as text and corrupt it. Conversely a `String` cannot hold
"arbitrary bytes": it holds *characters*, and turning bytes into characters
requires a charset. So:

- Images, zip files, class files, sockets carrying protocol data → **byte
  streams**.
- Logs, CSV, JSON, config, anything you would open in an editor → **character
  streams**.

The bridge classes are the ones people forget exist:

```java
// a socket gives you bytes; you want lines of text out of it
try (var in = new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8);
     var lines = new BufferedReader(in)) {
    String first = lines.readLine();
    System.out.println(first);
}
// Output: whatever the first \n-terminated line on the wire was - decoded as UTF-8,
//         not as whatever the server machine happened to have as its default
```

One more piece of vocabulary: almost every concrete stream is small, and the
interesting behavior comes from *wrapping*. That is the next section.

## 12.2 Buffering - the decorator pattern

A `FileInputStream` with no buffer asks the operating system for one byte at a
time. Every one of those `read()` calls is a system call: the CPU stops your
program, switches to the kernel, does the work, and switches back. Reading a
10 MB file byte-by-byte means ten million round trips for ten million bytes.

```java
// unbuffered: one syscall per read
try (var in = new FileInputStream("big.bin")) {
    int b;
    while ((b = in.read()) != -1) { /* process byte b */ }   // one syscall each
}

// buffered: one syscall per 8 KB, then the buffer hands out bytes in memory
try (var in = new BufferedInputStream(new FileInputStream("big.bin"))) {
    int b;
    while ((b = in.read()) != -1) { /* process byte b */ }   // syscall every ~8192 bytes
}
```

`BufferedInputStream` grabs a chunk (8 KB by default) on first read and serves
subsequent reads out of an array in ordinary memory. Same interface, same
results, orders of magnitude fewer kernel crossings. This is the **decorator
pattern**: wrap an object in another object that implements the same interface,
adding behavior on the way through. Every layer does one job:

```java
BufferedReader reader =
    new BufferedReader(                     // 3. buffer: chunk reads, gives readLine()
        new InputStreamReader(              // 2. decode: bytes → chars, with a Charset
            new FileInputStream(f),         // 1. source: bytes from a file
            StandardCharsets.UTF_8));
```

The nesting reads inside-out: innermost is the data source, each outer layer
adds one capability. `BufferedInputStream`, `BufferedOutputStream`,
`BufferedReader`, `BufferedWriter`, `PrintWriter`, `DataInputStream`,
`ObjectInputStream` - all decorators. When you see five constructors deep in
someone else's code, that is what you are looking at, and it is a good design:
you pay only for the layers you stack.

Rule of thumb: **buffer anything that comes from a file, a socket, or a
keyboard** unless you have measured otherwise. `BufferedReader.readLine` also
hides the `\n` vs `\r\n` mess, which is a bonus you will appreciate the first
time a Windows-written file lands on your Linux box.

## 12.3 Reading and writing text files the classic way

The classic read loop has one shape you should be able to write from memory:
wrap, loop until `readLine()` returns `null`, close via try-with-resources:

```java
import java.io.BufferedReader;
import java.io.FileReader;
import java.io.IOException;

public class CountComments {
    public static void main(String[] args) throws IOException {
        try (BufferedReader in = new BufferedReader(new FileReader("notes.txt"))) {
            String line;
            int total = 0, comments = 0;
            while ((line = in.readLine()) != null) {   // null = end of file
                total++;
                if (line.startsWith("#")) {
                    comments++;
                    System.out.println("comment: " + line);
                }
            }
            System.out.println("total=" + total + " comments=" + comments);
        }
    }
}
// Output: comment: # draft
//         total=12 comments=1
```

Two gotchas are baked into that snippet:

- `readLine()` returns `null` at end of file - not `-1`. The byte-stream version
  returns `-1`. You will mix them up once, get an infinite loop, and never again.
- `FileReader` decodes with the **platform default charset** (§12.7). On a
  machine whose default isn't UTF-8, a `café` in the file becomes `cafÃ©` in
  your `String`. The fix is one argument away (§12.7), but the default is what
  bites.

Writing is one line with `PrintWriter`, because it has `println` and `printf`
and never throws `IOException` from them - it swallows them, so you check
`checkError()` if you care:

```java
import java.io.FileWriter;
import java.io.IOException;
import java.io.PrintWriter;

public class WriteCsv {
    public static void main(String[] args) throws IOException {
        try (PrintWriter out = new PrintWriter(new FileWriter("report.csv"))) {
            out.println("name,count");
            out.printf("%s,%d%n", "apples", 3);
            out.printf("%s,%d%n", "pears", 11);
            if (out.checkError()) System.out.println("disk full or gone");
        }
    }
}
// Output (report.csv):
// name,count
// apples,3
// pears,11
```

`%n` instead of `\n` means the platform line separator, which matters if some
ancient consumer insists on `\r\n`. For anything new, prefer writing with NIO
(§12.4) and keep this loop for reading line-oriented files you don't want to
load whole.

## 12.4 The modern way: `Path` and `Files`

`java.nio.file` is the current API. `Path` is a value type describing a
location; `Files` is a static toolbox of operations. The methods you will
actually use:

```java
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

public class NioDemo {
    public static void main(String[] args) throws Exception {
        Path p = Path.of("data", "notes.txt");          // Path.of replaces Paths.get (Java 11+)

        Files.writeString(p, "first line\nsecond line\n");   // Java 11+, writes UTF-8
        String all = Files.readString(p);                    // Java 11+, reads UTF-8
        List<String> lines = Files.readAllLines(p);          // whole file, as a List<String>

        boolean exists = Files.exists(p);
        long size = Files.size(p);
        Files.copy(p, Path.of("data", "notes.backup.txt"),
                   java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        Files.deleteIfExists(Path.of("data", "notes.backup.txt"));

        System.out.println("exists=" + exists + " size=" + size + " lines=" + lines.size());
        System.out.println("first='" + lines.get(0) + "'");
    }
}
// Output: exists=true size=24 lines=2
//         first='first line'
```

Notes that save you a debugging session:

- `readString`/`writeString` (Java 11+) always use **UTF-8**. They are the
  default choice for whole files that fit in memory - which is most files.
- `readAllLines` loads the whole file. A 2 GB log file will not fit; use
  `Files.lines` instead, which streams:

```java
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;

public class TailDemo {
    public static void main(String[] args) throws Exception {
        try (Stream<String> lines = Files.lines(Path.of("app.log"))) {   // must close!
            long errors = lines.filter(l -> l.contains("ERROR")).count();
            System.out.println("errors=" + errors);
        }
    }
}
// Output: errors=0
```

`Files.lines` returns a `Stream`, and a stream over a file holds an open file
handle - so it is `AutoCloseable` and you must put it in try-with-resources
([chapter 9](09-exceptions-and-error-handling.md) has the rules). Skipping the
close doesn't break a short-lived program; it breaks a long-running service
that eventually runs out of handles.

- `Files.copy` needs `REPLACE_EXISTING` to overwrite, and throws
  `FileAlreadyExistsException` without it - deliberate, so a copy never silently
  destroys data.
- Almost every `Files` method throws `IOException`, checked - so `main` declares
  `throws Exception` or you handle it. That is the price of the classic
  exception contract, and it is fine at the top of a program.

## 12.5 File attributes and walking directories

You will not write a backup tool without asking questions about files first.
The cheap ones:

```java
Path p = Path.of("report.pdf");
System.out.println(Files.isRegularFile(p));                       // false for dirs
System.out.println(Files.isDirectory(p));
System.out.println(Files.size(p));                                // bytes
System.out.println(Files.getLastModifiedTime(p));                 // FileTime
System.out.println(Files.isHidden(p));
// Output: true
//         false
//         184320
//         2026-12-01T09:15:30Z
//         false
```

`Files.getLastModifiedTime` returns a `FileTime` - not `long`, not `Date`. Its
`toString()` is readable; if you need a number, `.toMillis()`.

For "find all the files under here," there is `Files.walk`, which returns a
`Stream<Path>` in depth-first order:

```java
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;

public class FindJava {
    public static void main(String[] args) throws Exception {
        try (Stream<Path> walk = Files.walk(Path.of("src"))) {
            walk.filter(Files::isRegularFile)
                .filter(f -> f.toString().endsWith(".java"))
                .forEach(System.out::println);
        }
    }
}
// Output: src/Main.java
//         src/util/Helper.java
```

Three things to know about `walk`:

- It visits **directories too** - filter with `Files::isRegularFile` or you will
  try to read a directory as a file.
- It must be closed (try-with-resources again), because it is a lazy stream over
  open directory handles.
- It follows no symbolic links by default, and it will happily walk into
  `node_modules` if you point it at the wrong root. If you only want files
  matching a pattern and you don't care about ordering, `Files.find` and
  `Files.list` are siblings with the same contract; for targeted searches,
  `Files.walkFileTree` with a `FileVisitor` lets you prune subtrees - that one
  is worth meeting when the walk gets expensive.

## 12.6 Closing streams - the only correct pattern

Everything above appears inside `try (...)`. That is not a style preference -
it is the only structure that closes reliably:

```java
BufferedReader in = null;
try {
    in = new BufferedReader(new FileReader("notes.txt"));
    String line = in.readLine();      // if THIS throws...
    ...
} finally {
    if (in != null) in.close();       // ...this still runs - but only if you wrote it
}
```

Manual closing fails in practice for three reasons: the `finally` gets omitted
during a refactor, `close()` itself can throw and eat the original exception,
and nested resources close in the wrong order. Try-with-resources fixes all
three - it closes in reverse declaration order, keeps the body's exception, and
attaches a `close()` failure as a suppressed exception. The full semantics are
in [chapter 9](09-exceptions-and-error-handling.md) (§9.5); the short version
for this chapter:

```java
try (var in = new BufferedReader(new FileReader("notes.txt"))) {
    System.out.println(in.readLine());
}   // closed here, no matter what - exception or not
// Output: first line
```

Every class in this chapter implements `AutoCloseable`: readers, writers,
streams, `Files.lines` output, `Properties` file handles. If you find yourself
writing `finally { ...close(); }` in new code, stop and use the resource
clause. The one rule: the resource variable must be a variable you can see -
you can't assign it later inside the `try`.

## 12.7 Character encodings - UTF-8 or regret

A `String` is characters. A file is bytes. The charset is the contract between
them, and every bug in this area is the same bug: two ends disagreeing about
which contract was used.

```java
import java.nio.charset.StandardCharsets;

public class Mojibake {
    public static void main(String[] args) {
        String word = "café";
        byte[] latin1 = word.getBytes(StandardCharsets.ISO_8859_1);  // é = one byte 0xE9
        byte[] utf8   = word.getBytes(StandardCharsets.UTF_8);        // é = two bytes

        System.out.println(new String(utf8, StandardCharsets.UTF_8));    // café
        System.out.println(new String(latin1, StandardCharsets.UTF_8));  // cafÃ©  <- the classic mojibake
    }
}
// Output: café
//         cafÃ©
```

The `Ã©` is what a UTF-8 `é` looks like when decoded as Latin-1 - you have seen
it on the web and in log files. It means one side wrote with one encoding and
the other read with another.

Where the platform default fits in: until Java 18 (JEP 400), `FileReader`,
`FileWriter`, `new String(bytes)`, and `getBytes()` all used the **JVM's default
charset**, which came from the OS - Windows-1252 in much of the West, something
else elsewhere. The same jar could produce different bytes on two machines.
Since Java 18 the default is UTF-8 everywhere, so new code mostly stops caring.
But the API still exists, and older APIs (`FileReader` without a charset,
`PrintWriter(Writer)` chains) still lean on defaults.

The habits that end the whole class of bugs:

```java
// 1. read and write UTF-8 explicitly - NIO does this for you
String text = Files.readString(Path.of("in.txt"));        // UTF-8 by definition
Files.writeString(Path.of("out.txt"), text);              // UTF-8 by definition

// 2. when you must use the classic API, pass the charset
new BufferedReader(new FileReader(f, StandardCharsets.UTF_8));

// 3. never decode bytes to a String "to take a peek" without a charset
new String(bytes, StandardCharsets.UTF_8);                // good
new String(bytes);                                        // depends on the machine
```

Also worth knowing: `StandardCharsets.UTF_8` is the constant for `"UTF-8"`,
`ISO_8859_1` for Latin-1 (handy for byte-level debugging because it round-trips
any byte), and US_ASCII for protocols that really are ASCII. When a file is
declared UTF-8 but contains invalid byte sequences, `Files.readString` throws
`MalformedInputException` rather than silently substituting - which is the
behavior you want, because silent substitution is how mojibake gets written to
disk in the first place.

## 12.8 Serialization - and the JSON reality

Java's built-in object serialization turns an object graph into bytes and back:

```java
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.io.Serializable;

public class SerDemo {
    static class User implements Serializable {
        private static final long serialVersionUID = 1L;   // the version number
        private String name;
        private transient String password;                 // never written to the stream

        User(String name, String password) {
            this.name = name;
            this.password = password;
        }
    }

    public static void main(String[] args) throws Exception {
        User u = new User("ada", "s3cret");
        try (var out = new ObjectOutputStream(new FileOutputStream("user.ser"))) {
            out.writeObject(u);
        }
        try (var in = new ObjectInputStream(new FileInputStream("user.ser"))) {
            User back = (User) in.readObject();
            System.out.println(back.name + " / password=" + back.password);
        }
    }
}
// Output: ada / password=null
```

The three moving parts:

- **`Serializable`** is a marker interface - no methods. Implementing it tells
  the runtime the object graph is writable; every referenced object must be
  serializable too, or you get `NotSerializableException` at write time, pointing
  at the exact field.
- **`serialVersionUID`** is the format's version number. Change a field without
  changing it and deserialization of old data throws
  `InvalidClassException` - the runtime comparing two incompatible layouts.
  Declare it explicitly (`serialVersionUID = 1L`) so your changes are a decision,
  not an accident.
- **`transient`** excludes a field: caches, loggers, passwords. It comes back as
  `null`/`0` after deserialization, so your class must cope with that.

Now the honest part. **Java serialization is a poor choice for data that outlives
the process or crosses a boundary**, for four reasons: it is Java-only (no other
language can read it), it is brittle across class changes (the version dance
above), it is not human-readable (you cannot diff or inspect it), and parsing
untrusted serialized data has a long history of security holes - gadget chains
where a crafted stream turns your classpath into an attacker's toolkit. The
official guidance is to treat deserialization of untrusted data as forbidden.

Which brings up the reality: **JSON won.** Jackson (`ObjectMapper`) and Gson
are the two libraries everyone reaches for, and this documentation stays
dependency-free, so here is the trade rather than a tutorial:

```java
// With a library (Jackson), the whole job is two lines:
// ObjectMapper m = new ObjectMapper();
// User u = m.readValue(json, User.class);
//
// This doc has no dependencies - so if you hand-roll parsing, know the caveats:
String json = "{\"name\":\"ada\",\"age\":36}";
// Manual parsing of anything real (escapes, nested objects, arrays,
// unicode, trailing commas your producer "helpfully" added) is a bug farm.
// Hand-rolling is fine ONLY for flat, controlled, own-format key=value blobs:
String name = json.substring(json.indexOf("\"name\":\"") + 8, json.indexOf("\""));
System.out.println(name);
// Output: ada
// ...and it breaks the moment the name contains a quote or a backslash.
```

That substring hack works exactly once, on your own data, on a good day. For
real JSON, take the dependency. For a config file with `key=value` lines, you
don't need JSON at all - `Properties` does it natively, next section.

## 12.9 Properties - and the persistence decision table

`java.util.Properties` is a `Hashtable<String, String>` with a file format built
in: `key=value` lines, `#` comments, no nesting, no structure. That is not a
limitation for configuration - it is a feature, because config that needs
nesting usually needed a decision instead.

```java
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

public class ConfigDemo {
    public static void main(String[] args) throws Exception {
        Path cfg = Path.of("app.properties");
        Files.writeString(cfg, """
                # app settings
                mode=fast
                workers=4
                """);

        Properties props = new Properties();
        try (var in = Files.newInputStream(cfg)) {     // any InputStream works
            props.load(in);
        }
        String mode = props.getProperty("mode", "safe");          // default if missing
        int workers = Integer.parseInt(props.getProperty("workers", "1"));
        System.out.println("mode=" + mode + " workers=" + workers);

        props.setProperty("region", "eu");                        // programmatic change
        try (var out = Files.newOutputStream(cfg)) {
            props.store(out, "app settings");                    // writes a timestamp comment
        }
    }
}
// Output: mode=fast workers=4
```

Everything is a `String` - `parseInt`/`parseBoolean` at the read end is your
job, and a missing key returning your default (not `null`) is the pattern that
keeps `NullPointerException` out of startup code. `store()` rewrites the file,
comments and all, so don't hand-edit it expecting your comments to survive a
programmatic write.

**The decision table** - when to reach for what:

| What you're storing | Use | Why |
| --- | --- | --- |
| Application config: ports, paths, flags | `Properties` | Flat, greppable, built into the JDK, defaults for free |
| Config with structure (lists, nesting) | JSON file + Jackson/Gson | `Properties` fights nesting; JSON doesn't |
| Data files your program owns (exports, logs, CSV) | NIO `Files` (§12.4) | UTF-8 by default, one-liners, no library |
| Data exchanged with another service | JSON (or the service's protocol) | Language-neutral, diffable, debuggable |
| Data queried, updated, or shared by several processes | A database | You are reimplementing one badly without it |
| Caching objects *within one JVM run* | Java serialization (rarely) | Fast enough, never leaves the process |
| Anything another program or language will read | JSON, not serialization | Java serialization is a Java-only format |

The pattern behind the table: **the format is a contract with whoever reads it
next.** If that reader is another Java program in the same process, Java's own
format is acceptable. If it is another service, another language, or a human
with `less`, choose an open format and pay the small parsing cost once.

## Where this shows up in real projects

1. **Configuration loading.** `app.properties` next to the jar, loaded with
   `Properties.load`, defaults for every key (§12.9) - the oldest and still
   most reliable pattern in JVM deployments.
2. **Log processing scripts.** `Files.lines` + `filter` + `count` over a
   multi-GB log without loading it into memory (§12.4) - the streaming version
   of "grep from Java."
3. **Report and export generation.** `PrintWriter.printf` for CSV, UTF-8 via
   NIO for anything that leaves the building (§12.3, §12.7).
4. **File upload services.** Byte streams for the payload (never a character
   stream - the bytes are not text), buffered, with the size checked before you
   buffer it all (§12.1).
5. **Migration and backup tools.** `Files.walk` to enumerate, `Files.copy` to
   replicate, `getLastModifiedTime` to skip unchanged files (§12.5).
6. **Cross-language APIs.** JSON at the boundary via Jackson/Gson - and
   Java serialization nowhere near it (§12.8).
7. **Build and deploy scripts.** Reading `pom.properties`, rewriting version
   files, checking `Files.exists` for a marker file before proceeding.
8. **Debugging encoding bugs.** The first question on any garbled-text ticket:
   which charset was used on each side? §12.7's mojibake example is the
   fingerprint of the answer.
9. **Anything with a reader or writer variable.** Try-with-resources from
   [chapter 9](09-exceptions-and-error-handling.md) around every one of them -
   including the `Files.lines` streams people forget are open handles.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| Text files show `cafÃ©` or `â€™` | One side wrote with charset A, the other read with the platform default | Read/write UTF-8 explicitly: `Files.readString`/`writeString`, or `FileReader(f, UTF_8)` |
| `readLine()` loop never ends (or NPEs) | Byte streams return `-1` at EOF; `Reader.readLine()` returns `null` | Loop on `!= null` for character streams, `!= -1` for byte streams |
| Program slows to a crawl reading a big file | One syscall per byte - unbuffered stream | Wrap in `BufferedInputStream`/`BufferedReader` (§12.2) |
| `Stream<Path>` or `Files.lines` runs out of file handles in a long-running service | The stream is lazy and holds an open handle; nobody closed it | `try (var lines = Files.lines(p)) { ... }` |
| `FileAlreadyExistsException` from `Files.copy` | Copy refuses to overwrite by default - a safety, not an oversight | Pass `StandardCopyOption.REPLACE_EXISTING` |
| Old data won't deserialize: `InvalidClassException` | A field changed and `serialVersionUID` didn't | Declare `serialVersionUID` explicitly; bump it when the layout changes on purpose |
| `transient` field comes back `null` and the code NPEs | Transient fields are never written - by design | Rebuild transient state after load; don't treat it as persisted |
| `Properties.getProperty("workers")` returns `null`, then `parseInt` throws | Key missing, no default given | Always pass a default: `getProperty("workers", "1")` |
| A `BufferedReader` variable "can't be assigned later" inside try-with-resources | The resource must be declared in the `try` header | Declare it there; assign other variables normally inside |
| A file written on Windows reads as garbage on Linux (before Java 18) | Platform default charset differed between the machines | Pin the charset everywhere; Java 18+ defaults to UTF-8 but old APIs still exist |
| Hand-rolled JSON parsing corrupts data with quotes or emoji | Escapes, multi-byte characters, and nesting are the actual format | Use Jackson or Gson for real JSON; `Properties` for flat config |

## Practice

1. Write the `CountComments` loop from §12.3 against a file you create with
   mixed `#` comments and data lines, using both `\n` and one line ending in
   `\r\n`. **Observe:** `readLine()` returns the text without either ending -
   the `\r\n` handling is the buffer's job, and it just works.
2. Read the same 10 MB file twice: once with a bare `FileInputStream` counting
   bytes, once with `BufferedInputStream`. Time both with `System.nanoTime()`.
   **Observe:** the buffered version is dramatically faster - the per-byte
   syscall cost is the whole difference.
3. Write a UTF-8 file containing `café` with `Files.writeString`, then read it
   back with `new String(Files.readAllBytes(p))` - no charset. Then decode it
   with `StandardCharsets.ISO_8859_1`. **Observe:** the first read says `café`,
   the second says `cafÃ©` - the bytes never changed, only the contract.
4. Use `Files.walk` on a directory tree you build yourself (three folders, six
   files). Print only regular files ending in `.txt`. Remove the
   `Files::isRegularFile` filter. **Observe:** directories start appearing in
   the output, and reading one as a file fails with an `IOException`.
5. Serialize the `User` from §12.8, change `name` to `firstName` in the class
   without touching `serialVersionUID`, and deserialize the old file.
   **Observe:** `InvalidClassException` - then declare a fresh
   `serialVersionUID` and watch it load with `name == null`.
6. Load the `app.properties` from §12.9 with a missing key and no default,
   then with `getProperty(key, "fallback")`. **Observe:** the first is `null`
   (and `parseInt` on it throws); the second is the fallback - the default
   argument is what keeps startup code quiet.
7. Write a tiny "backup" program: `Files.walk` a source folder, copy each
   `.txt` to a backup folder with `REPLACE_EXISTING`, and print
   `Files.size` of each copy. **Observe:** re-running overwrites cleanly the
   second time instead of throwing `FileAlreadyExistsException`.

## Questions

1. Why does Java have separate `InputStream` and `Reader` hierarchies instead
   of one? What breaks if you push image bytes through a character stream?
2. What is the decorator pattern, and how do the three wrappers in
   `new BufferedReader(new InputStreamReader(new FileInputStream(f), UTF_8))`
   compose?
3. Why is an unbuffered byte-by-byte read of a large file slow? Roughly how
   often does a `BufferedInputStream` hit the operating system?
4. `readLine()` and `read()` end loops differently. What does each return at
   end of file, and which family is each from?
5. What is the difference between `Files.readAllLines` and `Files.lines`, and
   what obligation does the second one create?
6. What is `serialVersionUID` for, what does `transient` do, and why is Java
   serialization a bad fit for data shared with another service?
7. The default charset was the OS's until Java 18. Name two APIs that still
   lean on it, and the two habits that remove the risk.
8. Using the decision table: you are writing an exporter that another team's
   Python service will read. Which format do you pick, and why not Java
   serialization?

## Answers

1. **Bytes and characters are different data.** A byte stream moves raw values
   0-255 with no interpretation; a character stream decodes bytes into Unicode
   characters using a charset. Pushing PNG bytes through a `Reader` reinterprets
   them as text and corrupts the file - and you cannot recover the original
   bytes reliably afterward. The split forces the encoding decision at the right
   layer:

   ```java
   byte[] png = Files.readAllBytes(Path.of("logo.png"));   // bytes: no decoding, no corruption
   // Output: 12483 bytes, identical to the file on disk
   ```

2. **A decorator wraps an object behind the same interface and adds behavior.**
   Layer by layer: `FileInputStream` supplies bytes from disk;
   `InputStreamReader` decodes those bytes into characters with the given
   charset; `BufferedReader` adds chunk buffering and `readLine()`. Each layer
   is independently useful and the stack reads inside-out - source first,
   capabilities outward.

3. **One syscall per byte.** Every `read()` crosses user/kernel boundary: save
   state, do the work, restore state - microseconds that multiply by millions.
   `BufferedInputStream` reads ~8 KB per syscall (its default buffer), so a
   10 MB file goes from ~10 million calls to ~1,280.

   ```java
   // Output (typical): unbuffered 4.2s, buffered 0.06s for the same 10 MB
   ```

4. **`Reader.readLine()` returns `null` at EOF**; **`InputStream.read()`
   returns `-1`.** Mixing them up gives either an infinite loop (`null != -1`
   is always true) or an immediate stop. Character streams → `null`, byte
   streams → `-1`.

5. **`readAllLines` loads the file into a `List<String>`; `lines` returns a
   lazy `Stream<String>`.** The stream holds an open file handle, so it must be
   closed - wrap it in try-with-resources or a long-running process leaks
   handles:

   ```java
   try (var s = Files.lines(Path.of("app.log"))) {
       System.out.println(s.count());
   }
   // Output: 1204   - handle closed at the closing brace
   ```

6. **`serialVersionUID` is the format version**; deserializing data written by
   a class with a different UID fails with `InvalidClassException` instead of
   producing a half-initialized object. **`transient` marks a field to skip** -
   it comes back as `null`/`0`. Java serialization is Java-only, brittle across
   class changes, unreadable to humans and other languages, and dangerous on
   untrusted input - so anything crossing a service boundary gets JSON (or a
   protocol the other side chose) instead.

7. **`FileReader`, `new String(byte[])`, `String.getBytes()`**, and
   `PrintWriter(new FileWriter(...))` all used the platform default. The
   habits: pass a charset explicitly where the API allows it, and prefer NIO
   (`Files.readString`/`writeString`), which is UTF-8 by definition.

   ```java
   String s = new String(bytes, StandardCharsets.UTF_8);   // good
   // Output: deterministic on every machine, Windows or Linux
   ```

8. **JSON.** The Python service cannot read Java's binary format without a
   Java runtime, and even then the class layout coupling makes it fragile. JSON
   is language-neutral, diffable, and debuggable with `curl`; the cost is a
   parsing library (Jackson/Gson) - a much smaller price than writing a
   cross-language serialization layer yourself.

## What you know now

- The two stream families and the rule that decides between them: bytes are
  bytes, text needs an encoding - plus the `InputStreamReader`/`OutputStreamWriter`
  bridges.
- The decorator pattern and why buffering turns a per-byte syscall storm into
  one read per 8 KB.
- The classic text loop (`readLine()` until `null`, `PrintWriter.printf`) and
  its EOF and default-charset gotchas.
- The NIO way: `Path.of`, `Files.readString/writeString/readAllLines/lines/copy/exists`,
  and which methods need `REPLACE_EXISTING`.
- Attributes (`size`, `getLastModifiedTime`) and `Files.walk` - directories
  included, close the stream.
- Try-with-resources as the only closing pattern that survives exceptions
  ([chapter 9](09-exceptions-and-error-handling.md)).
- Encodings: UTF-8 default since Java 18, where the platform default still
  hides, and how mojibake happens.
- Serialization's three moving parts - `Serializable`, `serialVersionUID`,
  `transient` - and why JSON won for anything cross-boundary.
- `Properties` for flat config, and the decision table for choosing a format
  on purpose.

Next: [Concurrency](13-concurrency.md) - threads, the race condition you have
to see to believe, and the tools that keep shared state sane.
