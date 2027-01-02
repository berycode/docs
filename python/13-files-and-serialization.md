---
layout: default
title: Files and serialization
parent: Python
nav_order: 13
---

# Files and serialization

Everything your program persists starts as bytes on a disk and comes
back as bytes; text, JSON, CSV and paths are layers built on top of
that fact. This chapter covers the text-versus-bytes split and the
encoding rule that prevents mojibake, `pathlib` as the modern way to
name files, the context managers that make file handling correct by
construction, the two formats you will write most (`json` and `csv`),
and the round trip — getting data out of your program and back in
without surprises. Keep `scratch.py` open; every example that touches
the disk uses `tempfile`, so running them leaves nothing behind.

## 13.1 Text and bytes: two layers, one disk

A file on disk is a sequence of bytes with no encoding attached. Python
gives you two kinds of file objects over those bytes: **binary mode**
hands back `bytes` untouched; **text mode** decodes each line with an
encoding as it reads and encodes it again as it writes:

```python
s = "café"
b = s.encode("utf-8")
print(b, len(b), len(s))          # Output: b'caf\xc3\xa9' 5 4
print(b.decode("utf-8"))          # Output: café
try:
    b.decode("ascii")
except UnicodeDecodeError as e:
    print(e.reason)
# Output: ordinal not in range(128)
```

Four facts in that block: `str` is characters, `bytes` is bytes; one
character can take several bytes (é is `c3 a9` in UTF-8, so `len(b)` is
5 while `len(s)` is 4); decoding is where "wrong encoding" becomes a
visible error rather than silent garbage; and the error names the byte
position and the reason, which is all you need to fix a mislabeled
file.

The same bytes decode to different text under different encodings,
which is why *guessing* is not a strategy:

```python
raw = b"caf\xe9"
print(raw.decode("latin-1"))      # Output: café
try:
    raw.decode("utf-8")
except UnicodeDecodeError as e:
    print(e.reason)
# Output: unexpected end of data
```

`latin-1` maps bytes 1:1 to code points, so it "works" on anything and
tells you nothing; UTF-8 is self-synchronizing and rejects the
malformed sequence. The practical rule: **open text files with
`encoding="utf-8"` explicitly** — the default comes from the locale
(`locale.getpreferredencoding()`), which on some machines is cp1252 —
and let `errors="strict"` (the default) raise instead of hiding the
problem. When you deliberately want to salvage broken input,
`errors="replace"` writes `�`, and when *writing*:

```python
try:
    "café".encode("ascii")
except UnicodeEncodeError as e:
    print(e.reason)
print("café".encode("ascii", errors="replace"))

# Output: ordinal not in range(128)
#         b'caf?'
```

Text mode also does one invisible thing: **newline translation**. On
read, whatever line ending the file uses (`\r\n`, `\n`, `\r`) comes
back as `\n`; on write, `\n` becomes the platform's line ending unless
you say otherwise:

```python
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / "t.txt"
    p.write_bytes(b"a\r\nb\r\n")
    with open(p, "rb") as f:
        print(repr(f.read()))                       # Output: b'a\r\nb\r\n'
    with open(p, "r", encoding="utf-8") as f:
        print(repr(f.read()))                       # Output: 'a\nb\n'
    with open(p, "r", encoding="utf-8", newline="") as f:
        print(repr(f.read()))                       # Output: 'a\r\nb\r\n'
```

Binary mode shows the truth; text mode normalizes; `newline=""`
disables the normalization when you need to see or control line
endings yourself (the `csv` module wants exactly that, §13.6).

## 13.2 `pathlib`: paths as objects

`os.path` gives you strings that happen to contain separators;
`pathlib.Path` gives you objects with methods, and joining is `/`:

```python
from pathlib import Path

p = Path("data") / "report.csv"
print(p.as_posix())                     # Output: data/report.csv
print(p.name, p.stem, p.suffix)         # Output: report.csv report .csv
print(p.parent.as_posix())              # Output: data
print(p.parts)                          # Output: ('data', 'report.csv')
```

`name` is the final component, `stem` is it without the extension,
`suffix` is the extension with the dot, `parent` is the containing
directory, `parts` is the split — all without a single `os.path.split`
call or separator string to get wrong on Windows. The rest of the
daily API, read and write:

```python
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / "notes.txt"
    p.write_text("line one\nline two\n", encoding="utf-8")
    print(p.read_text(encoding="utf-8"), end="")
    print(p.exists(), p.is_file(), p.is_dir())

# Output: line one
#         line two
#         True True False
```

`write_text` / `read_text` take an `encoding` and are the right tool
for small files (config, JSON, whole documents). Creating and finding
files:

```python
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    (root / "data").mkdir()
    (root / "data" / "a.csv").write_text("x", encoding="utf-8")
    (root / "data" / "b.csv").write_text("y", encoding="utf-8")
    (root / "notes.txt").write_text("z", encoding="utf-8")
    print(sorted(x.name for x in (root / "data").glob("*.csv")))
    print(sorted(x.name for x in root.glob("*.txt")))
    print([x.name for x in sorted(root.rglob("*.csv"))])

# Output: ['a.csv', 'b.csv']
#         ['notes.txt']
#         ['a.csv', 'b.csv']
```

`mkdir(parents=True, exist_ok=True)` is the form that never complains
about an existing directory; `glob` searches one level, `rglob`
recurses (`**/*.csv` style), and `unlink()` / `rename()` /
`iterdir()` cover delete, move and list. Two habits: pass
`encoding="utf-8"` to the text helpers (their default is the locale's,
same trap as §13.1), and build paths with `/` from a `Path` you already
have — string-concatenating separators is the bug `Path` exists to
remove. `Path.open()` accepts the same modes as builtin `open`, so
streaming (§13.4) works the same way.

## 13.3 `with`, modes, and the file protocol

Files are context managers — chapter 09's two-method protocol, with
`__exit__` calling `close()` — and that is the correct way to handle
every one of them:

```python
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / "out.txt"
    with open(p, "w", encoding="utf-8") as f:
        f.write("hello\n")
        print(f.closed)              # Output: False
    print(f.closed)                  # Output: True
```

Inside the block the file is open; on *every* exit — fall-through,
exception, `return` — it is closed, which flushes buffered writes and
releases the handle. Without `with`, CPython's reference counting often
closes it for you eventually, but "often" is not a guarantee: buffered
data can be lost on an exception, another process can be blocked from
the file (Windows locks open files), and the leak is invisible until
the handle limit. There is no reason to write `f = open(...)` in modern
Python; `with` is shorter than the assignment.

The mode letters, all of which matter:

```python
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / "log.txt"
    try:
        open(p, "r")
    except FileNotFoundError:
        print("FileNotFoundError")          # Output: FileNotFoundError
    with open(p, "x", encoding="utf-8") as f:
        f.write("first\n")
    try:
        with open(p, "x", encoding="utf-8"):
            pass
    except FileExistsError:
        print("FileExistsError")            # Output: FileExistsError
    with open(p, "a", encoding="utf-8") as f:
        f.write("second\n")
    print(p.read_text(encoding="utf-8"), end="")

# Output: FileNotFoundError
#         FileExistsError
#         first
#         second
```

`r` reads and fails if missing (the default mode); `w` **truncates
immediately** — opening an existing file with `w` empties it before you
write a byte; `x` creates exclusively and raises `FileExistsError` if
the path is taken — the safe "create a new file" spelling; `a` appends
and never overwrites; `+` adds read/write to any of them. Combine with
`b` for bytes (`"rb"`, `"wb"`), and note that `b` and a text encoding
cannot mix: `open(p, "wb")` then `f.write("text")` raises `TypeError:
write() argument must be str, not bytes`.

## 13.4 Reading and writing text

An open text file is an iterator of lines (chapter 12's protocol), so
the default way to process a file is a plain loop — one line in memory
at a time:

```python
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / "log.txt"
    p.write_text("alpha\nbeta\ngamma\n", encoding="utf-8")
    with open(p, encoding="utf-8") as f:
        for i, line in enumerate(f, 1):
            print(i, line.rstrip("\n"))

# Output: 1 alpha
#         2 beta
#         3 gamma
```

Each `line` still ends in `\n` (that is what the file contains), which
is why you `rstrip` or `strip` it — and why `line.split(",")` on a line
with a trailing newline produces a last field full of whitespace.
For small files, the whole-file reads are fine:

```python
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / "log.txt"
    p.write_text("alpha\nbeta\ngamma\n", encoding="utf-8")
    with open(p, encoding="utf-8") as f:
        text = f.read()                  # one str
    with open(p, encoding="utf-8") as f:
        lines = f.readlines()            # list[str]
    print(text == "".join(lines), len(lines))

# Output: True 3
```

`read()` for a whole document, `readlines()` when you want a list of a
small file, the `for` loop for anything that might be large — a
`readlines()` on a 40 GB log is a `MemoryError` waiting for a bad
day, while the loop costs one line. (A file object also supports
`seek(0)` to rewind and `read(n)` for chunks; after `read()`, the
position is at the end, so a later `write()` in the same handle appends
rather than replaces.)

Writing is the mirror, with one difference from `print` you should know
by heart:

```python
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / "out.txt"
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write("write adds nothing\n")
        print("print adds a newline", file=f)
        f.write("last line\n")
    print(repr(p.read_text(encoding="utf-8")))

# Output: 'write adds nothing\nprint adds a newline\nlast line\n'
```

`f.write` returns the number of characters written and appends
nothing; `print(..., file=f)` behaves like `print` to stdout and adds
`\n`. `newline="\n"` pins the line ending to LF so a file written on
Windows matches one written on Linux — without it, `\n` becomes
`\r\n` on Windows, which is exactly the kind of diff that ruins a
shared repository. Append with `"a"`, and create-or-replace is
`"w"` — knowing which one you are holding is the whole safety story
from §13.3.

## 13.5 `json`

JSON is Python's dict/list/str/int/float/bool/None spelled with
JavaScript's syntax, and the module has exactly four verbs: `dumps`
(to string), `loads` (from string), `dump` (to file), `load` (from
file):

```python
import json

data = {"name": "ada", "scores": [12, 9.5], "active": True, "note": None}
text = json.dumps(data, indent=2, sort_keys=True)
print(text)
print(json.loads(text) == data)

# Output: {
#           "active": true,
#           "name": "ada",
#           "note": null,
#           "scores": [
#             12,
#             9.5
#           ]
#         }
#         True
```

`true`/`false`/`null` are JSON's spellings of Python's `True`/`False`/
`None`, and `loads` maps them back — the round trip is the contract.
`sort_keys` gives deterministic output (diffable configs, stable
caches) and `indent` gives files humans can read; both cost bytes, so
drop them for network payloads.

The type boundary is where the surprises live:

```python
import datetime
import json

print(json.dumps([1, (2, 3)]))                 # Output: [1, [2, 3]]
try:
    json.dumps({"when": datetime.datetime(2020, 1, 1)})
except TypeError as e:
    print(e)

# Output: Object of type datetime is not JSON serializable
```

Tuples become lists — so a tuple you `loads` back is a list, and code
comparing to the original tuple fails; sets, custom objects and
`datetime` raise `TypeError` (fix with a `default=` callable that
converts, or convert before dumping); non-string dict keys are
stringified by `dumps`, which is why JSON objects are always `str`
keys on the way back. For money, floats are the wrong tool:
`parse_float=decimal.Decimal` keeps the digits honest:

```python
import json
from decimal import Decimal

print(json.loads('{"price": 1.10}', parse_float=Decimal))
# Output: {'price': Decimal('1.10')}
```

Files and failures:

```python
import json
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / "cfg.json"
    with open(p, "w", encoding="utf-8") as f:
        json.dump({"v": 1}, f)
    with open(p, encoding="utf-8") as f:
        print(json.load(f))

try:
    json.loads("{bad}")
except json.JSONDecodeError as e:
    print(e.msg, e.pos)

# Output: {'v': 1}
#         Expecting property name enclosed in double quotes 1
```

`JSONDecodeError` subclasses `ValueError` (chapter 09's hierarchy), so
`except ValueError` around a parse is correct; `e.msg` and `e.pos` say
what and where, which is what you put in an API error response instead
of the raw traceback. One last knob: `ensure_ascii=False` writes real
UTF-8 characters instead of `\u00e9` escapes — the right choice for
`encoding="utf-8"` files, the wrong one for a protocol that must stay
ASCII.

## 13.6 `csv`

The `csv` module reads and writes the quoting rules that make CSV
correct — and those rules are the entire reason not to write your own:

```python
import csv
import io

buf = io.StringIO()
w = csv.writer(buf, lineterminator="\n")
w.writerow(["name", "role"])
w.writerow(["ada", "engineer"])
w.writerow(["grace, jr.", "admiral"])
print(buf.getvalue(), end="")

# Output: name,role
#         ada,engineer
#         "grace, jr.",admiral
```

The comma inside `grace, jr.` forced quotes automatically — hand
`line.split(",")` that row and it produces three fields instead of two.
`lineterminator="\n"` overrides the module's default `\r\n` so the
output looks the way you expect; when writing to a real file, open it
with `newline=""` (§13.1) exactly as the docs say, or the newline
translation doubles up. Reading is the mirror, and `DictReader` gives
you dicts keyed by the header row:

```python
import csv
import io

text = "name,role\nada,engineer\ngrace,admiral\n"
rows = list(csv.DictReader(io.StringIO(text)))
print(rows)
print(rows[0]["name"])

# Output: [{'name': 'ada', 'role': 'engineer'}, {'name': 'grace', 'role': 'admiral'}]
#         ada
```

Rows with missing or extra columns are handled explicitly — you choose
what fills the gap:

```python
import csv
import io

text = "name,role\nada\ngrace,admiral,extra\n"
for r in csv.DictReader(io.StringIO(text), restval="-"):
    print(r)

# Output: {'name': 'ada', 'role': '-'}
#         {'name': 'grace', 'role': 'admiral', None: ['extra']}
```

`restval` fills missing trailing fields; extras land under the
`None` key (change it with `restkey=`). And the two habits that keep
CSV honest: **never split or format CSV yourself** —

```python
import csv

line = '"grace, jr.",admiral'
print(line.split(","))
print(next(csv.reader([line])))

# Output: ['"grace', ' jr."', 'admiral']
#         ['grace, jr.', 'admiral']
```

— and remember **every field is a string**: `row["age"]` is `"42"`,
so convert at the boundary (`int(row["age"])`) and convert back with
`str(...)` when writing, letting `csv` handle quoting, embedded
newlines and the delimiter dialect (sniffer and custom `dialect`s
exist for TSV and friends).

## 13.7 Round trips, atomic writes, and choosing a format

"Getting data out and back in" is only solved if the round trip is
tested — `loads(dumps(x)) == x` — because the type boundary
(§13.5) quietly changes things:

```python
import json

payload = {"ids": [1, 2, 3], "ok": True, "name": None}
assert json.loads(json.dumps(payload)) == payload
print("round trip ok")

# Output: round trip ok
```

Run that against your real payload before shipping the writer: tuples
come back as lists, tuples with non-ASCII keys or floats can differ,
and anything outside the JSON type set never made it in. The second
half of a safe round trip is **atomic replacement** — never write a
file in place, because a crash halfway leaves a truncated file that
the next run faithfully loads:

```python
import json
import os
import tempfile
from pathlib import Path

def save(path, data):
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data), encoding="utf-8")
    os.replace(tmp, path)          # atomic rename on the same filesystem

with tempfile.TemporaryDirectory() as tmp:
    p = Path(tmp) / "cfg.json"
    save(p, {"v": 1})
    save(p, {"v": 2})
    print(p.read_text(encoding="utf-8"))
    print(sorted(x.name for x in Path(tmp).iterdir()))

# Output: {"v": 2}
#         ['cfg.json']
```

Write the new content to a sibling temporary file, then `os.replace`
— the reader sees either the old file or the new one, never a
half-written one, and the directory listing proves no `.tmp` is left
behind. This is how state files, configs and caches should be written
in every program that can be interrupted.

Choosing the format, in the order you should ask:

1. **Configuration or anything crossing a trust boundary** → `json`
   (or `tomllib` for TOML config: `tomllib.loads('port = 8080')`
   gives `{'port': 8080}`, read-only and stdlib since 3.11).
2. **Tables for spreadsheets, exports, data interchange** → `csv`,
   through the module, with `newline=""` and explicit encoding.
3. **Logs, reports, anything a human reads** → plain text with
   `write`/`print(file=f)`.
4. **Your own Python objects, cached and never shared** → `pickle`,
   with the warning that `pickle.loads` on untrusted data executes
   arbitrary code — a pickle is a program, not a data format. JSON or
   a re-parseable structure for everything else.
5. **Relational data with queries** → the built-in `sqlite3`, which
   beats a directory of JSON files the moment you need to look
   something up.

Whichever format: `encoding="utf-8"` on every text open, `with` around
every handle, `os.replace` for anything that must not be seen
half-written, and a round-trip assertion in your tests.

## Where this shows up in real projects

1. **Configuration and state files** — `json.load` at startup,
   atomic `os.replace` on save, `sort_keys`/`indent` so configs diff
   cleanly in review: the pattern behind every `settings.json` and
   every cache your tool writes.
2. **Logs and data processing** — `for line in open(...)` under `with`
   over multi-gigabyte files, `csv.DictReader` for exports from
   billing or analytics, `islice` (chapter 12) for sampling — all
   streaming, one record at a time.
3. **APIs and services** — request and response bodies are
   `json.dumps`/`json.loads` with `JSONDecodeError` mapped to a 400
   response; `ensure_ascii` and `indent` are protocol decisions, not
   cosmetics.
4. **Reports and exports** — `csv.writer` producing files Excel can
   open, `Path` building output directories with `mkdir(parents=True)`,
   LF newlines so the same file looks identical on every platform.
5. **Checkpoints and backups** — pickle or JSON snapshots written
   atomically, `tempfile` for scratch space, `pathlib` globs for
   finding the previous run's files.

## Common mistakes

- **Not passing `encoding=`.** The default is the platform locale, so
  the same script writes UTF-8 on one machine and cp1252 on another.
  Fix: `encoding="utf-8"` on every `open`, `read_text` and
  `write_text`.
- **Mixing bytes and text.** `f.write("text")` on a `"wb"` file raises
  `TypeError`, and decoding with the wrong codec raises
  `UnicodeDecodeError` — or worse, `latin-1` "succeeds" and garbles
  the data. Fix: `"rb"`/`"wb"` for bytes, `"r"`/`"w"` plus encoding
  for text, and never guess an encoding on real data.
- **Opening with `w` when you meant to append or check.** `w`
  truncates on open — the classic way to overwrite the file you were
  about to read. Fix: `"a"` to append, `"x"` to create exclusively,
  and a read-then-replace flow for updates.
- **Skipping `with`.** An exception loses buffered writes and leaves
  the handle open (Windows then refuses the next open). Fix: one
  `with` per file, nesting when several are open together.
- **`readlines()` on a big file.** The whole file lands in memory at
  once. Fix: iterate the file object — it is already an iterator of
  lines — and `read()` only for files you know are small.
- **Forgetting lines keep their newline.** `line.split(",")` leaves a
  `\r` in the last field and comparisons fail mysteriously. Fix:
  `line.rstrip("\n")` or `line.strip()` before splitting, or let
  `csv.reader` handle it.
- **Hand-rolled CSV.** `split(",")` breaks on quoted commas and
  embedded newlines; f-string formatting breaks on quotes in the data.
  Fix: `csv.reader`/`csv.writer`/`csv.DictReader`, `newline=""`, and
  convert types yourself since every field arrives as `str`.
- **Assuming JSON returns your types.** Tuples come back as lists,
  dict keys are strings, `datetime` raises `TypeError`, floats are
  binary. Fix: convert after `loads`, `default=`/`parse_float=` on
  `dumps`/`loads`, and a round-trip assertion in tests.
- **Trusting `pickle`.** `pickle.loads` on data from elsewhere runs
  arbitrary code by design. Fix: JSON (or another re-parseable
  format) for anything you did not write yourself seconds ago.
- **Writing a file in place.** A crash mid-write leaves a truncated
  file that loads as corrupt. Fix: write `.tmp`, `os.replace` — §13.7.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **Bytes versus text.** Run §13.1's `encode`/`decode` block and the
   `latin-1` block, then write `b"a\r\nb"` to a temp file and read it
   three ways (`"rb"`, `"r"` with default newline, `"r"` with
   `newline=""`).
   **Observe:** `b'caf\xc3\xa9' 5 4` — characters versus bytes —
   `ordinal not in range(128)` from ASCII, `café` from latin-1 against
   `unexpected end of data` from UTF-8 on the same bytes, and the three
   reads giving `b'a\r\nb'`, `'a\nb'` and `'a\r\nb'`: translation is a
   text-mode feature, not a property of the file.
2. **`pathlib` anatomy.** Run §13.2's path block, then print
   `p.with_suffix(".txt")`, `p.parent / "archive" / p.name`, and glob
   for `*.CSV` in a directory containing `a.csv`.
   **Observe:** `report.txt` from `with_suffix`, a joined
   `data/archive/report.csv` built with `/` and no separator strings,
   and an empty glob — matching is case-sensitive on some platforms,
   which is the reminder to lowercase deliberately rather than hope.
3. **Modes and `with`.** Run §13.3's `x`/`a` block, then open the same
   file with `"w"` in the middle of it and print the content, and drop
   the `with` from a write followed by an exception.
   **Observe:** `FileNotFoundError` for `r` on a missing path,
   `FileExistsError` for the second `x`, `first / second` from append —
   then an emptied file from `"w"`, showing truncation happens at open
   time, before any write.
4. **Line iteration.** Run §13.4's reading block, then compare
   `line.rstrip("\n")` against `line.strip()` on a line with leading
   spaces, and loop over a 100 000-line file with `for` versus
   `readlines()`, printing `len()` of each.
   **Observe:** `1 alpha / 2 beta / 3 gamma` with the newline removed
   exactly, `strip` also eating the leading spaces you may have wanted
   to keep, and identical line counts from both approaches while only
   one holds the whole file in memory at once.
5. **JSON round trip.** Run §13.5's dumps block, the tuple/`datetime`
   block, and the `parse_float` block; then dump a payload containing
   a tuple and `loads` it back.
   **Observe:** `True` from the equality check on plain JSON types,
   `[1, [2, 3]]` — tuple in, list out — `TypeError: Object of type
   datetime is not JSON serializable`, and `Decimal('1.10')` keeping
   the exact digits the float would round.
6. **CSV, done by the module.** Run §13.6's writer, `DictReader` and
   missing/extra-field blocks, then feed the writer a field containing
   both a comma and a quote and parse it back with `csv.reader`.
   **Observe:** `"grace, jr.",admiral` quoted automatically, the
   split-versus-reader contrast (`['"grace', ' jr."', 'admiral']`
   against `['grace, jr.', 'admiral']`), `{'name': 'ada', 'role': '-'}`
   from `restval`, and the round-tripped field arriving exactly as it
   went in.
7. **Atomic writes.** Run §13.7's `save`, then break it: write
   directly to `p` instead of the `.tmp` and simulate a crash by
   raising between `write_text` and `replace`; also run the
   round-trip `assert` with a tuple inside the payload.
   **Observe:** `{"v": 2}` with only `cfg.json` in the directory from
   the correct version, a truncated or missing `cfg.json` from the
   broken one, and the `assert` failing once a tuple becomes a list —
   the round trip catching the type change before a user does.

That loop — write, read back, compare — is chapter 01's feedback cycle
pointed at the disk: every encoding error, `FileExistsError` and failed
round-trip assertion is the file telling you exactly which layer of the
translation you got wrong.

## Questions

1. Distinguish text mode from binary mode: what does each hand back,
   what translation happens on read and on write, and what does
   `newline=""` change? Quote the §13.1 outputs that show `len(b) !=
   len(s)` and explain why guessing an encoding with `latin-1` is a
   trap.
2. Why must you pass `encoding="utf-8"` explicitly? What is the
   default, what do `errors="strict"` and `errors="replace"` do, and
   which exception does encoding raise with what information in it?
3. Give the `pathlib` operations behind `name`, `stem`, `suffix`,
   `parent` and `parts` for `data/report.csv`, plus the spellings for
   create-directory, one-level glob, recursive glob and read/write of
   a small text file. Why is `/` better than string concatenation here?
4. What does `with` guarantee for a file, and what can go wrong
   without it? Compare `r`, `w`, `x` and `a` — including what `w` does
   *before* you write anything — and give the exception each mode
   raises when its precondition fails.
5. State the difference between `f.write`, `print(..., file=f)`,
   `f.read`, `f.readlines` and iterating the file object. When is
   `readlines()` the wrong choice, and what does `newline="\n"` on
   write buy you?
6. Name the four JSON verbs and the exact type mapping between Python
   and JSON. What happens to a tuple, a `set` and a `datetime` on the
   way out, and how do `parse_float` and `ensure_ascii=False` change
   what comes back in?
7. Why is `line.split(",")` wrong for CSV? Demonstrate what
   `DictReader` does with missing and extra columns (`restval`,
   `restkey`), and state the two open-mode rules for CSV files.
8. Define a safe round trip and explain the atomic-write sequence in
   §13.7. Why is `os.replace` the crucial step, and what is wrong with
   `pickle.loads` on data you did not produce? Give your format-choice
   order in one line each.

## Answers

1. Text mode (`"r"`, `"w"`) decodes bytes into `str` with an encoding
   and translates line endings: on read any of `\r\n`, `\n`, `\r`
   becomes `\n`; on write `\n` becomes the platform ending unless
   `newline=` says otherwise. Binary mode (`"rb"`, `"wb"`) moves raw
   `bytes` with no translation — §13.1 shows `b'a\r\nb\r\n'` from
   `"rb"`, `'a\nb\n'` from text mode and `'a\r\nb\r\n'` from text mode
   with `newline=""`, which disables the translation. `len(b) == 5`
   versus `len(s) == 4` because é is two bytes in UTF-8 but one
   character — bytes and characters are different units. `latin-1`
   decodes any byte sequence without complaint, so a mislabeled file
   "works" and returns mojibake instead of an error; UTF-8 raises
   `UnicodeDecodeError` and tells you the file is not what it claims.
2. The default encoding comes from the locale
   (`locale.getpreferredencoding()`), so the same script writes one
   encoding on a UTF-8 Linux box and cp1252 on some Windows setups —
   passing `encoding="utf-8"` makes the file's content independent of
   the machine. `errors="strict"` (the default) raises on undecodable
   input so problems surface immediately; `errors="replace"`
   substitutes `�` and continues — a deliberate salvage mode, and on
   encode `"café".encode("ascii", errors="replace")` gives `b'caf?'`.
   Wrong encodings raise `UnicodeEncodeError`/`UnicodeDecodeError`
   with the byte position, the codec and the reason (`ordinal not in
   range(128)`).
3. For `data/report.csv`: `p.name` is `report.csv`, `p.stem` is
   `report`, `p.suffix` is `.csv`, `p.parent` is `data`, `p.parts` is
   `('data', 'report.csv')`. Create directories with
   `mkdir(parents=True, exist_ok=True)`; one level with `glob("*.csv")`,
   recursive with `rglob("*.csv")`; small files with
   `p.read_text(encoding="utf-8")` / `p.write_text(text,
   encoding="utf-8")`. `/` joins through `Path` so the separator is
   chosen per platform, an empty or absolute path is handled correctly,
   and there is no string to get wrong.
4. `with` closes the file on every exit path — normal, exception,
   `return` — which flushes buffered writes and releases the handle;
   without it you can lose data on a crash, leak handles, and (on
   Windows) block other processes from the file. `r` reads and raises
   `FileNotFoundError` if missing; `w` **truncates the file at open
   time** and raises if the path cannot be written; `x` creates and
   raises `FileExistsError` if it exists; `a` appends and never
   overwrites (creating the file if needed). `w` truncating before the
   first write is the mode that destroys data.
5. `f.write(s)` writes the string exactly, adds no newline, returns a
   character count; `print(..., file=f)` formats like stdout and adds
   `\n`. `f.read()` returns the whole file as one `str` and leaves the
   position at the end; `f.readlines()` returns a `list[str]`; iterating
   the file object yields lines lazily, one at a time — the right
   choice for large files, since `readlines()` holds everything in
   memory (a `MemoryError` risk on multi-GB input). `newline="\n"`
   on write suppresses platform translation so a file written on
   Windows ends lines with LF, matching every other platform.
6. The four verbs: `json.dumps(obj) -> str`, `json.loads(str) -> obj`,
   `json.dump(obj, file)`, `json.load(file) -> obj`. Mapping: `dict`
   ⇄ JSON object (keys become strings), `list` ⇄ array, `str` ⇄
   string, `int`/`float` ⇄ number, `True`/`False` ⇄ `true`/`false`,
   `None` ⇄ `null`. A tuple comes back as a list (`[1, (2, 3)]` dumps
   to `[1, [2, 3]]`), a `set` and a `datetime` raise `TypeError`, and
   `parse_float=Decimal` returns exact decimal digits for prices
   instead of binary floats, while `ensure_ascii=False` writes real
   UTF-8 characters instead of `\uXXXX` escapes.
7. `line.split(",")` ignores quoting: `'"grace, jr.",admiral'` splits
   into `['"grace', ' jr."', 'admiral']` — three wrong fields — while
   `csv.reader` returns `['grace, jr.', 'admiral']`. `DictReader`
   maps each row to a dict by the header; missing trailing fields get
   `restval` (`{'name': 'ada', 'role': '-'}`), and extra columns land
   under the `restkey` key (`None: ['extra']` by default). Open CSV
   files with `newline=""` (so the module sees the real line endings)
   and an explicit `encoding="utf-8"`; never `split(",")` or
   f-string formatting for either direction, and convert types yourself
   because every field is a `str`.
8. A safe round trip asserts `loads(dumps(x)) == x` on the real
   payload before shipping — it catches tuples becoming lists, key
   stringification and float changes at test time. The atomic sequence
   is: write the new content to a sibling `.tmp`, then `os.replace(tmp,
   path)`; `replace` is atomic on the same filesystem, so a reader sees
   either the whole old file or the whole new one and a crash never
   leaves a truncated `cfg.json` (§13.7 shows `{"v": 2}` with only
   `cfg.json` left in the directory). `pickle.loads` on foreign data
   executes arbitrary code — a pickle is a program — so use JSON/TOML
   for anything untrusted. Order: JSON (or `tomllib` for config) for
   structured interchange, CSV for tables, plain text for humans,
   `pickle` only for your own caches, `sqlite3` when you need queries.

## What you know now

- Disk holds bytes; Python adds two layers over them — binary mode
  moves `bytes` untouched, text mode decodes with an encoding and
  translates newlines — and `encoding="utf-8"` explicitly is the rule
  that keeps output machine-independent.
- Encoding mistakes are visible: `UnicodeDecodeError`/
  `UnicodeEncodeError` name the byte position and reason, `latin-1`
  silently "works" on anything, and `errors="replace"` is for salvage,
  not for daily use.
- `pathlib.Path` builds paths with `/`, exposes `name`/`stem`/
  `suffix`/`parent`/`parts`, reads and writes small files with
  `read_text`/`write_text` (encoding included), and finds files with
  `glob`/`rglob` after `mkdir(parents=True, exist_ok=True)`.
- Files are context managers: `with` closes on every path, `w`
  truncates at open, `x` creates exclusively, `a` appends, `b` means
  bytes — so the mode you open is a decision, not a default.
- Streaming is the default: iterate a file object for one line at a
  time, `read()` for small whole documents, `readlines()` only when
  the file is known small; `f.write` adds nothing while
  `print(..., file=f)` adds a newline, and `newline="\n"` pins line
  endings across platforms.
- `json` maps dicts/lists/str/int/float/bool/None to JSON and back,
  turns tuples into lists, refuses `datetime`/sets with `TypeError`,
  and offers `indent`/`sort_keys` for files, `parse_float` for exact
  numbers and `JSONDecodeError` (a `ValueError`) for bad input.
- `csv` owns the quoting rules — quoted commas, `DictReader` with
  `restval`/`restkey`, every field a `str` — and the split-versus-reader
  demonstration is why hand-rolled CSV never survives real data.
- Data leaving the program must be proven to come back: round-trip
  assertions catch type changes, `.tmp` + `os.replace` makes writes
  crash-safe, and the format choice (JSON, CSV, text, pickle, SQLite)
  follows who reads the file and whether you trust them.

Next: Concurrency and asyncio — chapter 14: threads, the GIL,
`threading`/`concurrent.futures`, `asyncio`, and the deadlocks you can
see coming.
