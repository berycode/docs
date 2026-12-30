---
layout: default
title: What Python actually is
parent: Python
nav_order: 1
---

# What Python actually is

Python sold itself on one promise: **write the file, run the file, see the
answer.** No semicolons, no type declarations, no build script — you type
`python script.py` and it does what you said. That reads like a shortcut, and
it is one, but not the cheap kind. Behind that single command sit a compiler,
an instruction set, a cache directory of `.pyc` files, and a virtual machine
translating your text on every run.

Those decisions are where the surprises live later. Python *does* compile —
it just does it for you, at runtime, one module at a time. "Python" is not one
program but a family of implementations with one blessed reference. Dynamic
typing is not weak typing. And whitespace is not decoration: it is syntax, so
the indentation you thought was cosmetic turns out to be load-bearing.

We'll run that pipeline end to end, see what lands in `__pycache__` and why,
settle what people mean when they say a feature "is in Python", and build the
two habits that separate people who have written Python from people who can
read a traceback and know what broke.

You'll want Python 3.11 or newer installed and a terminal open. Every
command here runs as written.

## 1.1 What actually happens when you run `python script.py`

One command, three stages: Python reads your file, parses it and compiles it
to **bytecode**, then feeds those instructions to its interpreter loop one at
a time. There is no build step, no `python compile` command, no artifact to
keep — compilation happens the moment a module is loaded, then execution
starts immediately:

```
   greet.py ──parse & compile──► bytecode ──interpreter loop──► results
       │                            │
       │                            └── cached per module, only if imported:
       │                                __pycache__/greet.cpython-314.pyc
       └── source: the only thing you edit
```

Bytecode is not machine code: it is instructions for CPython's own abstract
stack machine — `LOAD_SMALL_INT`, `STORE_NAME`, `BINARY_OP` — which is why a
`.pyc` is useless outside a matching interpreter and double-clicking it does
nothing. The honest one-liner: **Python compiles, it just does it for you,
at runtime, per-module.**

The cache is where people get bitten. Imported modules get their bytecode
written to `__pycache__/` so the next run skips the compile step:

```python
# greet.py
def hi(name):
    return f"hello, {name}"

# runner.py
import greet

print(greet.hi("ada"))
# Output: hello, ada
```

Run `python runner.py` and look at the folder: `__pycache__/greet.cpython-314.pyc`.
Three details worth knowing:

- **The tag is implementation plus version** (`cpython-314`), so caches from
  3.12 and 3.14 sit side by side — Python 3 moved them into `__pycache__` in
  3.2 because Python 2's `greet.pyc` beside `greet.py` was overwritten by
  whichever interpreter ran last.
- **Your main script is never cached.** Run `python greet.py` and no `.pyc`
  appears — only imports are cached. The file on the command line becomes
  `__main__`, and you are about to edit it anyway.
- **Invalidation is a header, not a hash.** Each `.pyc` records the source's
  mtime and size; if either differs, Python recompiles, so ordinary editing
  is safe. Stale cache needs both to match while content differs — what
  happens when files are copied with timestamps preserved (`rsync -t`,
  unzip).

Two knobs: `python -B` (or `PYTHONDONTWRITEBYTECODE=1`) stops `.pyc` files
being written at all, and `python -m compileall pkg/` writes them up front —
what you want in a container image so the first run doesn't recompile every
import.

## 1.2 The reference implementation: CPython, PyPy, Jython — and PyPI

When someone says "Python", they almost always mean **CPython**: the
reference implementation, written in C, which defines what the language and
standard library do. It is not the only one, and the difference settles a lot
of confusing advice:

| Name | What it is | When you meet it |
| --- | --- | --- |
| **CPython** | The reference implementation, written in C | What `python3` runs on your machine |
| **PyPy** | A separate runtime with a tracing JIT — same language, different guts | Long-running pure-Python services |
| **Jython** | Python on the JVM; its Python 3 story is still unfinished | Java shops calling Python from JVM code |
| **IronPython** | Python on .NET | Legacy .NET integration |
| **MicroPython** | A lean subset that fits on a microcontroller | ESP32 boards, Raspberry Pi Pico (§1.6) |

One confusion deserves a line: **PyPI is not an implementation.** PyPI is
the *Python Package Index* — the website `pip` downloads from. PyPy and PyPI
differ by two letters and are unrelated; everybody mixes them up once.

Then the version reality: a new `3.x` lands every October and gets five
years of fixes, so the live window is roughly 3.11 through 3.14, older
releases are on borrowed time, and Python 2 — dead since 1 January 2020 —
still turns up in legacy scripts. A feature "is in Python" only means *it is
in the reference and standard library of some version of some
implementation*, and your interpreter decides if you have it:

```python
import sys
print(sys.version.split()[0])      # the exact version
print(sys.implementation.name)     # which implementation
print(sys.executable)              # the exact binary you invoked
# Output: 3.14.3
#         cpython
#         /usr/bin/python3     (yours will differ)
```

Run that before trusting internet advice: `python3` on your box is not
"Python" in the abstract, it is one binary, one implementation, one version.

## 1.3 Dynamic is not the same as weak

Two different axes get collapsed into one word in conversation, and keeping
them apart is most of understanding Python's type system:

- **Static vs dynamic — when are types checked?** Static languages check at
  compile time; Python checks at run time, when the line actually executes.
- **Strong vs weak — what does the language do implicitly?** Python never
  converts a string to a number behind your back to make an operator work, so
  it is strongly typed:

```python
print("5" * 3)
print("5" + 1)
# Output: 555
#         TypeError: can only concatenate str (not "int") to str
```

The comparison that makes it click is JavaScript, which is dynamic *and*
weak: `"5" + 1` is `"51"` and `"5" - 1` is `4`, because the runtime coerces
whichever way the operator wants, while Python refuses and tells you. So
dynamic does not mean unchecked, and certainly not "no types" — every object
has a type at runtime, it just isn't checked until the line runs.

The model behind that: **names are labels attached to objects, not boxes
holding values.** Assignment binds a name to an object; it does not copy
anything:

```python
a = [1, 2]
b = a          # a second label on the SAME list
b.append(3)
print(a)       # Output: [1, 2, 3]
print(a is b)  # Output: True
```

`a` and `b` are two stickers on one list — that is **aliasing**, the source
of half the "why did my list change?" bugs you will ever write. Rebinding is
the other half: `a = a + [4]` builds a *new* list and rebinds `a`, while
`b += [5]` mutates the shared object in place — same-looking syntax,
opposite effects on every other alias.

Which leads to the preview: `is` asks *"same object?"*, `==` asks *"same
value?"*. They usually agree, and that agreement is a trap: CPython caches
small integers (-5 through 256) and some short strings, so identical values
are sometimes one object and sometimes two that merely look alike. The
gotcha that bites everyone:

```python
x, y = 256, 256
u, v = 257, 257
print(x is y)          # Output: True   (guaranteed: small-int cache)
print(u is v)          # Output: True   in one file — but False line by line in a REPL
print(257 is 257)      # Output: SyntaxWarning: "is" with 'int' literal. Did you mean "=="?
```

Never use `is` to compare values: `==` for contents, `is None` for the
sentinel. And the honest cost — nothing catches a wrong type before the line
runs, so Python ships type hints plus external checkers as the optional
static layer (chapter 16).

## 1.4 Indentation is syntax

Python finds block boundaries by looking at whitespace: the body of an `if`,
`for`, `def` or `class` is the indented region beneath it, so the parser
needs that indentation unambiguous — and when it isn't, it says so with the
error every beginner meets in the first hour:

```python
total = 0
for n in range(5):
total += n
print(total)
# Output: IndentationError: expected an indented block after 'for' statement on line 2
```

`IndentationError` is a subclass of `SyntaxError`, so it fails at compile
time, before a single instruction runs. The sibling error is worse and
Python 3 specific:

```
TabError: inconsistent use of tabs and spaces in indentation
```

Python 2 let a tab count as eight spaces and quietly ran code whose
indentation meant different things in different editors; Python 3 refuses to
guess. PEP 8 — the style guide, §1.5 — says **four spaces per level, spaces
rather than tabs**, and every formatter (`black`, `ruff format`) enforces it.

Why the trade: braces can be mismatched, they invite the dangling-else
argument, and they say nothing about where a block visually ends. Significant
whitespace means structure is visible in any editor, any diff, any `grep`,
and there is exactly one way to format code, so style arguments have nothing
left to argue about. What it costs: whitespace mistakes are hard errors, and
pasting code from a web page with somebody else's tabs breaks a working file
in one line.

## 1.5 The Zen of Python

Type `import this` and the interpreter prints nineteen lines written by Tim
Peters in 2002, an Easter egg that has quietly become the language's design
brief:

```
import this
# Output:
# The Zen of Python, by Tim Peters
#
# Beautiful is better than ugly.
# Explicit is better than implicit.
# Simple is better than complex.
# Errors should never pass silently.
# There should be one-- and preferably only one --obvious way to do it.
# Namespaces are one honking great idea -- let's do more of those!
```

Those are not decoration. What a couple of them actually buy you:

- **"Readability counts."** Code is read far more often than it is written —
  often by you, six months later, with none of the context you have now.
  Cleverness taxes every future reader; clarity is what compounds.
- **"Simple is better than complex."** The design bar for a dependency or an
  abstraction: does it remove more complexity than it adds? A package that
  saves twenty lines and costs an upgrade cycle has failed the test.
- **"Explicit is better than implicit."** No hidden coercion, no ambient
  state — when something surprising happens, the cause is on the line above.
- **"Errors should never pass silently."** The direct prohibition on
  `except: pass`, which swallows `KeyboardInterrupt`, disk failures and your
  own bugs with equal enthusiasm.

Here is the part people get wrong: the Zen is enforced **culturally, not by
the compiler** — PEP 8, linters, code review, and the formatter everyone
runs. Python will happily execute ugly, deeply nested code without a
complaint. `import this` is a reminder you chose to ask for, not a rulebook
the language checks.

## 1.6 Where Python actually runs

The range is wider than most people assume, and each spot has a reason:

- **Scripts and CLI tools** — cron jobs, CI steps, one-off data munging;
  `argparse` is in the standard library, so a real tool needs no dependencies.
- **Web backends** — Django, FastAPI, Flask: batteries-included admin and ORM
  on one end, typed routes and generated OpenAPI docs on the other, all
  running behind gunicorn or uvicorn.
- **Data and ML** — pandas, NumPy, PyTorch: the reason Python won the last
  decade, because the expensive loops are written in C and you call them.
- **Automation and DevOps** — Ansible is written in it, `boto3` drives AWS,
  Selenium drives browsers, and half of your CI is a `.py` file.
- **Embedded** — MicroPython and CircuitPython on ESP32 boards and the
  Raspberry Pi Pico: a subset of the language on a chip with a few hundred KB
  of RAM, REPL over serial.
- **The REPL** — type `python` with no arguments and you are in an
  interactive session: no file, no build, no save, the fastest feedback loop
  you have. `python -i script.py` drops you in after the script finishes with
  all its variables alive.

That last one has a price — the gotcha that bites everyone: **state lives in
the session, not in the file.** A notebook works because of a cell you ran
two days ago that nothing on disk reproduces, so "restart kernel and run all"
is the only real test of whether it is a program or a diary.

Now the honest limits — not the old myths. "Python can't build a GUI" is
largely obsolete: the Qt bindings (PySide6) are genuinely good, and Tkinter
ships in the box. The real constraints are:

- **Startup time.** A hello-world script spends most of its wall clock
  booting the interpreter and importing modules, not running your code —
  which is why `ruff` is Rust and pre-commit hooks feel sluggish.
- **CPU-bound single-threaded work.** Pure Python loops run five to fifty
  times slower than the equivalent C, and the interpreter has no JIT by
  default to save you (§1.7).
- **Mobile.** Kivy exists, but there is no first-class toolchain anywhere
  close to Swift or Kotlin — if your product is an app, Python is not the
  choice.

## 1.7 What the language will cost you

Everything above has a bill, and pretending otherwise is how people end up
rewriting a service at 2 a.m. Four items:

**Speed.** Every `a + b` is a runtime dispatch: look up the type of `a`, find
its `__add__`, handle a decline, allocate the result. Attribute access is a
lookup too, and with no static types the interpreter cannot specialize ahead
of time — CPython 3.13 added an experimental JIT you can compile in, but a
default build is still a bytecode interpreter, so plan for that.

**The GIL, in one paragraph.** CPython allows only one thread to execute
Python bytecode at a time, guarded by the global interpreter lock. Threads
still help — the lock is released during blocking I/O, so a web server can
wait on fifty sockets — but two CPU-bound threads in one process use one
core, not two. Free-threaded builds (no GIL) now exist but are opt-in and
the ecosystem is still catching up. The full story is chapter 14.

**Packaging.** A `venv` you must remember to activate, `pip` versus `uv`,
`pyproject.toml`, pinning versions, the `python` versus `python3` naming
problem — the part of Python with the worst reputation, and chapter 17's job
to defuse it.

**Why people put up with all of it.** Because for most jobs, developer time
beats machine time. Hardware got twice as fast and an engineer's month did
not. Python is where you compose the parts that are already fast — NumPy,
polars, a database, a C or Rust extension for the one loop that matters —
and you buy back the slow ninety-five percent with time you could not have
bought at any price. The trade is deliberate: machine time where it is
cheap, human time where it is scarce.

## Where this shows up in real projects

1. **Cold-start pain in CLI tools** — every `pre-commit` run pays interpreter
   boot plus imports first; that is why ruff is Rust, and why
   `python -m compileall` in a Dockerfile cuts first-run time.
2. **Stale bytecode in images and archives** — a `COPY`, `rsync -t` or unzip
   that preserves timestamps can leave a `.pyc` claiming to match source it
   doesn't; `python -B` or deleting `__pycache__` in the build kills that bug
   class.
3. **`python` versus `python3` on Linux and macOS CI** — `command not found`,
   or the system interpreter refusing `pip install` with
   `externally-managed-environment` (PEP 668); the fix is a venv created
   explicitly in the workflow.
4. **Notebooks that only run top to bottom** — a cell works because of one
   you ran yesterday; "restart and run all" is the acceptance test, and CI
   tools exist to run notebooks headless.
5. **Web worker counts** — Gunicorn and uvicorn run several processes
   because one process can use one core; scaling a Django or FastAPI service
   is a process count question, not a thread count question.
6. **Cron jobs with the wrong interpreter** — `#!/usr/bin/env python3` in the
   shebang and `sys.executable` logged at startup; half of "works in my
   terminal, fails at 3 a.m." is a `PATH` difference.
7. **Glue code between services** — a nightly script that pulls an API,
   reshapes it with pandas, and writes a CSV: if it fails, it fails alone, at
   night, with a stack trace somebody screenshots.
8. **The hot loop found in production** — `cProfile` reports 80% of the time
   in one pure-Python inner loop; the fix is NumPy vectorization,
   `itertools`, or one function moved to a C or Rust extension.

## Common mistakes

| Symptom | Why it happens | Fix |
| --- | --- | --- |
| Edited the source, reran it, got old behavior | Stale `__pycache__`: the source was copied with its timestamp preserved, so the `.pyc` header still "matches" — or you edited a different copy | Delete `__pycache__`, run `python -B`, confirm the path with `mod.__file__` |
| `python: command not found`, or Python 2 runs instead | The bare `python` isn't guaranteed on Linux/macOS, and used to mean Python 2 (dead since 2020) | Use `python3`, or better: `python3 -m venv .venv` and let the venv win |
| Looked for a compiled binary and found none | Python compiles to bytecode in memory at run time and interprets it — no build step, no artifact | Run `python script.py`; reach for PyInstaller only when you must ship an executable |
| `a is b` is `False` although `a == b` is `True` | `is` tests identity (one object), `==` tests value equality; caches cover only small ints and some short strings, within one compilation | Use `==` for values and `x is None` for sentinels — never `== None`, never `is` for data; expect `SyntaxWarning: "is" with 'int' literal` when you slip |
| A branch on `sys.version_info` never runs | Version checks rot the day a new release ships, and patch levels differ across machines | Feature-detect instead: `try: from zoneinfo import ZoneInfo except ImportError: ...` |
| `TabError: inconsistent use of tabs and spaces in indentation` | An editor inserted a tab, or a paste carried mixed indentation | Insert four spaces, never tabs (PEP 8), and normalize the file once |
| `TypeError: unsupported operand type(s) for +: 'int' and 'str'` in "dynamically typed" Python | Dynamic means checked at run time, not unchecked — Python is strongly typed and refuses implicit conversion | Print `type(x)` at the boundary, parse input yourself, add type hints and a checker (chapter 16) |
| Works in your shell, dies as a service or cron job | A different interpreter is running: system Python, venv or container, different `PATH` | Log `sys.executable` at startup and activate the venv inside the unit file |

## Practice

Work these in one scratch directory, breaking each on purpose first.

1. Build §1.1's `greet.py` and `runner.py`, run `python runner.py`, then run
   `python greet.py` directly, listing the folder after each.
   **Observe:** the first run creates `__pycache__/greet.cpython-314.pyc`
   (tagged with your version), the second creates no cache for `greet` at all
   — only imports are cached, never the file you named on the command line.
2. Delete `__pycache__`, then run the script as `python -B runner.py` (or set
   `PYTHONDONTWRITEBYTECODE=1` first).
   **Observe:** identical output, no `.pyc` written — the cache is an
   optimization you can delete or disable without changing behavior.
3. In the REPL (`python`, no arguments), run `a = [1, 2]`, then `b = a`, then
   `b.append(3)`, then `print(a)`.
   **Observe:** `[1, 2, 3]` — one list, two labels. Now try `a = a + [4]`
   and print `a is b`: rebinding broke the alias that `+=` would have kept.
4. Compare identity and equality: in one file, print `256 is 256`, a pair of
   257s in variables, and `[1] == [1]` versus `[1] is [1]`; then type the
   same assignments line by line into the REPL.
   **Observe:** the file prints `True True True False`, the REPL gives
   `False` for the 257 pair, and the literal warns
   `SyntaxWarning: "is" with 'int' literal` — identity is not equality.
5. Save the file from §1.4 with the unindented `total += n`, run it, then
   indent it with a tab next to four spaces and run it again.
   **Observe:** first `IndentationError: expected an indented block after
   'for' statement on line 2`, then `TabError: inconsistent use of tabs and
   spaces in indentation` — two complaints, both raised before any of your
   code ran.
6. Run `python -c "import this"` and read all nineteen lines; then run
   `"5" * 3` and `"5" + 1` in the REPL.
   **Observe:** the Zen prints, multiplication repeats the string, and
   addition raises `TypeError: can only concatenate str (not "int") to str`
   — the same line returns `"51"` in JavaScript: the whole
   strong-versus-weak distinction in one experiment.

That loop — edit, run, read the error — is the feedback cycle of the
language. Every chapter after this one runs inside it.

## Questions

1. Walk through `python script.py` from start to finish: the three stages,
   what bytecode actually contains, and where the `.pyc` files end up.
2. Why can you say Python compiles "for you, at runtime, per-module"? What
   invalidates a `.pyc`, when does one go stale, and what do `-B` and
   `python -m compileall` do?
3. What do people usually mean by "Python"? How do CPython, PyPy, Jython and
   PyPI differ, and how do you ask your own interpreter exactly what it is?
4. Separate the two typing axes: static versus dynamic, strong versus weak.
   Why does `1 + "1"` raise `TypeError` in Python while `"5" + 1` silently
   yields `"51"` in JavaScript?
5. Explain names-are-labels: what does `a = b` do, how do `a = a + [4]` and
   `b += [5]` differ for every other name, and what separates `is` from `==`?
6. Why is indentation syntax in Python? What error does an empty block give,
   what does mixing tabs and spaces give, what does PEP 8 recommend, and what
   did Python gain from the trade?
7. Take two lines of the Zen and say what they change about how you write
   code. Who enforces them, and — looking back at §1.7 — why do developers
   accept Python's speed, GIL and packaging costs at all?

## Answers

1. Python reads the file, parses it, and compiles it to bytecode — an
   instruction set for its own stack machine, not machine code for your CPU —
   then executes those instructions one at a time in a loop. Imported modules
   are cached in `__pycache__/name.cpython-3XX.pyc`, tagged with
   implementation and version so two interpreters coexist, and each file
   records the source's mtime and size to decide when to recompile. The file
   you named is the exception: it runs as `__main__` and is never cached,
   because you are about to edit it.

2. There is no build command: compilation happens whenever a module is
   loaded — at run time, one module at a time, before its first instruction
   executes. Invalidation compares the source's mtime and size against the
   `.pyc` header, so normal editing is always safe; staleness needs both to
   match while content differs — files copied with timestamps preserved
   (`rsync -t`, unzip). `python -B` (or `PYTHONDONTWRITEBYTECODE=1`) stops
   caches being written; `python -m compileall` writes them ahead of time,
   which is what you want in a container image.

3. Almost always CPython, the reference implementation written in C, whose
   behavior defines correct Python. PyPy is a different runtime with a tracing
   JIT — same language, faster on long-running pure-Python work; Jython runs
   on the JVM with its Python 3 story unfinished; PyPI is not an
   implementation at all but the package index `pip` downloads from. Ask your
   interpreter directly: `sys.version`, `sys.implementation.name`,
   `sys.executable`. A feature "is in Python" only if your implementation and
   version ship it.

4. The axes are independent. Static versus dynamic asks *when* types are
   checked: Python checks at run time, so errors surface when the line
   executes rather than when you build. Strong versus weak asks *what the
   language does implicitly*: Python never converts to make an operator work,
   so `1 + "1"` raises
   `TypeError: unsupported operand type(s) for +: 'int' and 'str'`, while
   JavaScript coerces and gives `"51"`. Python is dynamic *and* strong — and
   "dynamic" never means "no types": every value carries a type, it just
   isn't verified before the line runs.

5. Assignment sticks a label onto an object instead of storing a value in a
   box, so `a = b` makes both names point at one object — aliasing, which is
   why mutating through `b` changes `a`. `a = a + [4]` builds a new list and
   rebinds `a`, leaving other names untouched; `b += [5]` calls the in-place
   `__iadd__` on the shared object, so every alias sees it. `==` compares
   values, `is` compares identity, and because CPython caches small integers,
   `is` agrees with `==` by accident — hence the `SyntaxWarning` on
   `257 is 257`.

6. The parser uses indentation to find block boundaries, so whitespace is
   part of the grammar. An empty body raises
   `IndentationError: expected an indented block after 'for' statement on
   line 2` — an `IndentationError` is a `SyntaxError`, so it fails before any
   instruction runs — and mixing tabs with spaces raises
   `TabError: inconsistent use of tabs and spaces in indentation`, because
   Python 3 refuses to guess where Python 2 pretended a tab was eight spaces.
   PEP 8 says four spaces, spaces rather than tabs. Gained: no braces to
   mismatch, no dangling-else argument, structure visible in every diff, one
   canonical formatting. Cost: whitespace mistakes are hard errors.

7. "Readability counts" means code is read far more often than written, so
   clarity beats cleverness; "Simple is better than complex" is the bar for
   every dependency — it must remove more complexity than it adds or it
   doesn't earn its upgrade cycle. Nothing enforces the Zen in the compiler:
   Python runs ugly code happily; it is enforced culturally — PEP 8,
   linters, formatters, review. The costs in §1.7 (no default JIT, one
   bytecode-executing thread per process, packaging friction) are accepted
   because developer time is the scarce resource: machine time is cheap and
   replaceable, human hours are neither.

## What you know now

- Python compiles to bytecode for you, at run time, one module at a time —
  there is no build step and no separate compiler to invoke.
- `__pycache__/*.pyc` caches *imported* modules, tagged with implementation
  and version and invalidated by source mtime and size; your main script is
  never cached, and `-B` / `compileall` are the two knobs.
- CPython is the reference implementation behind almost every `python3`;
  PyPy and Jython are alternatives, PyPI is a package index, and
  `sys.implementation` plus `sys.executable` name your actual binary.
- Dynamic is not weak: Python checks types at run time and refuses implicit
  conversion, while every value still carries a type.
- Names are labels on objects: `a = b` aliases, `+` rebinds while `+=`
  mutates in place, and `is` tests identity — an unsafe equality test.
- Indentation is syntax: empty blocks give `IndentationError`, mixed tabs
  give `TabError`, and PEP 8 says four spaces.
- The Zen is a cultural contract (PEP 8, linters, review), not a compiler
  rule — a working checklist rather than a poster.
- The real costs: startup time, CPU-bound single-thread speed with no JIT,
  one GIL-guarded thread per process (chapter 14), packaging friction
  (chapter 17) — all paid in developer time, which is the bargain.

Next: Types and variables — chapter 02: names versus objects, the built-in
types you'll actually use, truthiness, and the mutable-default-argument trap
you'll hit in your first month.
