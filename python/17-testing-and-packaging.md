---
layout: default
title: Testing and packaging
parent: Python
nav_order: 17
---

# Testing and packaging

Code that runs on your machine is a hobby; code that runs on everybody's
machine is a project, and the difference between the two is entirely
mechanical: an isolated environment, declared dependencies, one config
file, tests that can fail a build, and a formatter that ends style
arguments forever. This chapter covers `venv`, `pip`, `pyproject.toml`,
`pytest`, `ruff` and the `src/` layout, then walks the whole path from a
fresh checkout to an installed command. Every command ran exactly as
shown; the trailing times in pytest's summaries vary run to run. This is
the last chapter of the course — after the exercises, it closes.

## 17.1 The shape of a project

A script is one file. A project is a directory where every part has one
job, and the modern Python layout looks like this:

```text
wordcount/
├── pyproject.toml          # metadata, dependencies, tool config
├── README.md               # what it is and how to use it
├── src/
│   └── wordcount/
│       ├── __init__.py     # marks the package
│       ├── core.py         # the actual logic
│       └── cli.py          # the command-line entry point
└── tests/
    └── test_core.py        # one test file per source file, roughly
```

Three decisions in that tree do more work than they look like they do.

**`src/` keeps you honest.** Without it, running `python -m pytest` from
the project root puts the root on `sys.path`, so `import wordcount` finds
whatever directory happens to sit next to the tests — including a stale
`wordcount/` folder you forgot about. Under `src/`, the package is not
importable until it is installed or explicitly added to the path
(§17.4's `pythonpath = ["src"]`), which means the code your tests import
is the code you would actually ship.

**`tests/` stays outside the package.** Test files are for development:
they do not belong in the wheel, and pytest's default discovery finds
them precisely because they are named `test_*.py` in a directory you
point it at.

**`pyproject.toml` is the single source of truth.** Metadata,
dependencies, pytest settings and ruff settings all live in one file at
the root (§17.4), so a new contributor reads one file and knows the
whole project. The tree is boring on purpose: boring layouts are the
ones tools already understand.

## 17.2 Virtual environments

The system Python is shared territory. `pip install requests` there
pollutes every other project on the machine, two projects that need
different versions of the same library cannot coexist, and an upgrade
for one script quietly changes another. A **virtual environment** is the
fix: a private interpreter plus a private `site-packages`, sharing the
base interpreter's binary but nothing else.

Creating one costs a command, and you can prove it is a separate world
with the check from [chapter 16](16-typing-and-introspection.md) —
`sys.prefix` differs from `sys.base_prefix` only inside an environment:

```text
python --version
# Output: Python 3.14.3

python -m venv .venv
# (no output; a .venv/ directory appears)

.venv\Scripts\python.exe -c "import sys; print(sys.prefix != sys.base_prefix)"
# Output: True

python -c "import sys; print(sys.prefix != sys.base_prefix)"
# Output: False
```

(The commands above are Windows spellings; on macOS and Linux the
interpreter is `.venv/bin/python`.) `python -m venv .venv` builds
`.venv/` with its own `python.exe`, its own `pip` and its own
`site-packages`, all pointing at the same underlying 3.14 installation —
so you get isolation without a second full copy of the interpreter.

**Activation** puts the environment first on `PATH` for the current
shell: `.venv\Scripts\activate` on Windows, `source .venv/bin/activate`
elsewhere; the prompt grows a `(.venv)` prefix, and from then on `python`
and `pip` mean the venv's. Activation is convenience, not mechanism —
without it you can always call the interpreter directly, and pip will
confirm which environment it is writing into:

```text
.venv\Scripts\python.exe -m pip --version
# Output: pip 25.3 from ...\.venv\Lib\site-packages\pip (python 3.14)
```

Two habits keep this from ever biting you. Always spell installs as
**`python -m pip`**, never bare `pip`: a bare `pip` may belong to a
different interpreter entirely, which is the classic "I installed it and
the import still fails" of [chapter 01](01-what-python-actually-is.md)'s
`PATH` section. And add `.venv/` to `.gitignore` on the first commit —
environments are local, enormous, and not portable between machines.

## 17.3 Dependencies and pip

Your project is your code plus other people's code, and the list of
other people's code is the thing that breaks when it is not written
down. The simplest written-down form is a `requirements.txt` next to
your project:

```text
requests>=2.31
pytest>=8.0
```

Installing it into the active environment pulls every named package and
its own dependencies from PyPI:

```text
python -m pip install -r requirements.txt
# Output: Requirement already satisfied: requests>=2.31 in ...site-packages (2.34.2)
#         Requirement already satisfied: pytest>=8.0 in ...site-packages (9.2.0)
```

(paths elided above; on a fresh environment the same command prints
`Successfully installed ...` instead of `Requirement already satisfied`).

The `>=` operator is a **floor**, not a pin: it says "2.31 or anything
newer". That is right for a library — you want users to be able to
install your package alongside the newest `requests` — and wrong for an
application you need to rebuild next year, where the exact versions you
tested against are the point. For those, freeze what is actually
installed:

```text
python -m pip freeze > requirements.lock.txt
# (writes exact versions, e.g. requests==2.34.2)
```

Day-to-day pip is four commands: `python -m pip install requests` adds
one package, `python -m pip install -r requirements.txt` adds a list,
`python -m pip install -U requests` upgrades one, and `python -m pip
uninstall requests` removes it — each one operating on the environment
you are standing in, which is why §17.2 came first. `pip` resolves and
installs; it does not decide *which* packages your project needs — that
declaration lives in `pyproject.toml`.

## 17.4 `pyproject.toml`: one file, four jobs

Since PEP 621, a project's description lives in a single TOML file at
the root. This is the complete file for the `wordcount` project used
throughout this chapter:

```text
[build-system]
requires = ["setuptools>=68"]
build-backend = "setuptools.build_meta"

[project]
name = "wordcount"
version = "0.1.0"
description = "Count words in a file"
requires-python = ">=3.11"
dependencies = ["requests>=2.31"]

[project.scripts]
wordcount = "wordcount.cli:main"

[tool.pytest.ini_options]
testpaths = ["tests"]
pythonpath = ["src"]

[tool.ruff]
line-length = 100
```

Four jobs, four tables. **`[build-system]`** tells pip how to turn the
directory into a wheel when you install or publish it (§17.8).
**`[project]`** is the metadata: name, version, the Python versions you
support, and the *library-facing* dependency floors — the `>=` style of
§17.3. **`[project.scripts]`** declares a console command: the key is
the command name, the value is `module:function` to call — install the
project and you get a runnable `wordcount`. **`[tool.*]`** is where
pytest and ruff read their configuration, replacing the `pytest.ini`,
`setup.cfg` and `.flake8` files older projects scatter around.

TOML is data, so you can read your own configuration back with the
`tomllib` module from [chapter 13](13-files-and-serialization.md):

```python
import tomllib

d = tomllib.load(open("pyproject.toml", "rb"))
print(d["project"]["name"], d["project"]["version"])
print(d["project"]["dependencies"])
print(d["project"]["scripts"]["wordcount"])
print(d["tool"]["ruff"]["line-length"], d["tool"]["pytest"]["ini_options"]["testpaths"])

# Output: wordcount 0.1.0
#         ['requests>=2.31']
#         wordcount.cli:main
#         100 ['tests']
```

That output is the whole contract in four lines: version `0.1.0`, one
dependency with a floor, a `wordcount` command mapped to
`wordcount.cli:main`, ruff on 100-column lines, pytest looking in
`tests/`. `tomllib` is read-only and ships with 3.11+, so any script can
parse the same file pip and pytest do — one file, one truth, no
drift between what your tools do and what your documentation claims.

## 17.5 `pytest`: assertions, failures, selection

A test is a function whose name starts with `test_`, containing plain
`assert` statements. No class, no runner object, no ceremony — pytest
collects the functions and executes them:

```python
def divide(a, b):
    if b == 0:
        raise ZeroDivisionError("cannot divide by zero")
    return a / b


def test_divide():
    assert divide(6, 3) == 2.0


def test_fraction():
    assert divide(7, 2) == 3.5


def test_zero():
    import pytest

    with pytest.raises(ZeroDivisionError, match="cannot divide"):
        divide(1, 0)
```

```text
python -m pytest -q

...                                                                      [100%]
3 passed in 0.01s
```

Three dots, three passes. `-q` keeps the output to the summary, and the
final number is what a continuous-integration job reads: pytest's exit
code is `0` only when everything passed, so the same command that
prints `3 passed` also gates the merge.

Failures are where pytest earns its keep. Change `test_fraction` to
expect `3.6` and run again:

```text
python -m pytest -q

.F.                                                                      [100%]
================================== FAILURES ===================================
________________________________ test_fraction ________________________________

    def test_fraction():
>       assert divide(7, 2) == 3.6
E       assert 3.5 == 3.6
E        +  where 3.5 = divide(7, 2)

test_calc.py:12: AssertionError
=========================== short test summary info ===========================
FAILED test_calc.py::test_fraction - assert 3.5 == 3.6
1 failed, 2 passed in 0.10s
```

Read the anatomy: the `>` line is the statement that failed, `E` lines
are pytest's explanation — it **rewrites your `assert` at collection
time** so the error shows both sides and, with `+ where`, the values in
between, instead of a bare `AssertionError`. The short summary names the
one failing test for people who scroll, and the exit code is nonzero, so
CI turns red.

Two selection habits cover most daily use: name a file to run just it
(`python -m pytest tests/test_core.py -q` → `1 passed in 0.01s`), and
`-k` to filter by name pattern — useful when one assertion out of two
hundred is broken. Running `python -m pytest -q -k fraction` on the
broken file above prints the same failure block and ends with:

```text
=========================== short test summary info ===========================
FAILED test_calc.py::test_fraction - assert 3.5 == 3.6
1 failed, 2 deselected in 0.06s
```

Note what `pytest.raises` in the first block is doing: it asserts that
the exception *happened*, turning chapter 09's error paths into
first-class tests. Code you have never seen fail is code you have never
tested.

## 17.6 Fixtures, parametrize, monkeypatch

Tests need shared setup — a file, a database row, a clean environment —
and duplicating it in every function is how test suites rot. A
**fixture** is a function decorated with `@pytest.fixture` that pytest
calls for you: name it as a parameter of the test and pytest supplies
the return value.

```python
import pytest


@pytest.fixture
def numbers():
    return [1, 2, 3]


def test_sum(numbers):
    assert sum(numbers) == 6


@pytest.mark.parametrize("a,b,expected", [(1, 2, 3), (10, 5, 15)])


def test_add(a, b, expected):
    assert a + b == expected
```

```text
python -m pytest -q

...                                                                      [100%]
3 passed in 0.01s
```

One fixture test plus `@pytest.mark.parametrize` with two rows gives
three tests: parametrize expands a single function into one test per
row, and each row shows up separately in the output and in failure
messages. Adding a third tuple adds a test with no new code — the
cheapest coverage you will ever buy.

Some setup cannot be a `return`: it needs a matching teardown. A
fixture that **`yield`s** gets exactly that — everything before the
`yield` runs before the test, everything after runs after it, even when
the test fails:

```python
import pytest


@pytest.fixture
def notes_file(tmp_path):
    path = tmp_path / "notes.txt"
    path.write_text("alpha beta gamma")
    yield path
    path.unlink()               # runs after the test, pass or fail


def test_word_count(notes_file):
    assert len(notes_file.read_text().split()) == 3
```

```text
python -m pytest -q

.                                                                        [100%]
1 passed in 0.04s
```

`tmp_path` is pytest's own fixture — a fresh temporary directory per
test, cleaned up by pytest — and the rule of thumb is to reach for
pytest's built-ins (`tmp_path`, `capsys`) before writing your own.

The third everyday fixture is **`monkeypatch`**, which changes
something for the duration of one test and restores it automatically
afterward — the isolation tool for code that reads globals, environment
variables or files:

```python
import os
import pytest


@pytest.fixture
def saved_path(monkeypatch):
    monkeypatch.setenv("APP_MODE", "test")
    return os.environ["APP_MODE"]


def test_mode(saved_path):
    assert saved_path == "test"


def test_env_not_leaked():
    assert "APP_MODE" not in os.environ
```

```text
python -m pytest -q

..                                                                       [100%]
2 passed in 0.01s
```

The second test is the point: `APP_MODE` existed during the first test
and is gone in the second, because monkeypatch undoes every change at
teardown. Tests that leak state pass alone and fail in suites, in the
worst possible order — fixtures are the fix, and they are also chapter
15's decorator machinery doing infrastructure work: `@pytest.fixture`
wraps your function and pytest calls the wrapper.

## 17.7 `ruff`: lint and format

Style arguments are a solved problem: one tool decides. `ruff` has two
subcommands, and they answer different questions — `ruff check` asks
"is anything wrong with this code?", `ruff format` asks "does it look
like everything else?".

```python
import os


def greet(name):
    message = f"hello {name}"
    return "hi"
```

```text
python -m ruff check app.py

F401 [*] `os` imported but unused
 --> app.py:1:8
  |
1 | import os
  |        ^^
help: Remove unused import: `os`
  |
  - import os
1 |
  |

F841 Local variable `message` is assigned to but never used
 --> app.py:5:5
  |
4 | def greet(name):
5 |     message = f"hello {name}"
  |     ^^^^^^^
6 |     return "hi"
  |
help: Remove assignment to unused variable `message`
  |
4 | def greet(name):
  -     message = f"hello {name}"
5 |     return "hi"
  |
note: This is an unsafe fix and may change runtime behavior

Found 2 errors.
[*] 1 fixable with `--fix` (1 unsafe fix available with `--fix --unsafe-fixes`).
```

Two errors, each with the file, the line, the offending source and a
suggested fix — `F401` is the unused import, `F841` the variable that is
assigned and never read. `F401` is safe to auto-fix; `F841` is marked
unsafe because deleting the assignment can change behavior if the
expression has side effects, which is why `--fix` fixes one and leaves
the other:

```text
python -m ruff check --fix app.py

(the F841 report again, then the tail of the output:)
Found 2 errors (1 fixed, 1 remaining).
1 unsafe fix available with `--fix --unsafe-fixes`.
```

`ruff format` is the second half, and it settles the spacing, quoting
and indentation questions by rewriting the file:

```text
python -m ruff format --check messy.py

unformatted: File would be reformatted
 --> messy.py:1:9
  |
  - def add( a,b ):
  -   return a+b
1 + def add(a, b):
2 +     return a + b
  |

1 file would be reformatted

python -m ruff format messy.py

1 file reformatted
```

`--check` is the CI mode: it prints what it would change and exits
nonzero, without touching files. Run it once for the diff, once without
it for the fix, and the third run confirms the state you want to stay
in:

```text
python -m ruff format --check messy.py

1 file already formatted

python -m ruff check clean.py

All checks passed!
```

Both tools read `[tool.ruff]` from `pyproject.toml` (§17.4), so
`line-length = 100` applies to every machine that runs them — no local
editor config to disagree with, no `black` versus `ruff format` debate
in review. Wire `ruff check .` and `ruff format --check .` into the same
job as `python -m pytest -q` and the three questions — does it work, is
it clean, does it look right — get answered before a human reads the
diff.

## 17.8 From checkout to installed package

Everything so far runs from the project directory. The last step is
turning the directory into something installable. The `build` package
does it:

```text
python -m pip install build
python -m build
# (progress lines elided)

Successfully built wordcount-0.1.0.tar.gz and wordcount-0.1.0-py3-none-any.whl
```

Two artifacts: the `.tar.gz` **sdist** is the source distribution (what
a downstream build starts from), the `.whl` **wheel** is the packaged
code ready to unzip into any environment. Both come from the same
directory and the same `[build-system]` table — the backend declared in
§17.4 is what `build` invoked.

For development you do not want a copy at all; you want your edits to be
visible to imports immediately. **Editable installs** do that:

```text
python -m pip install -e .
# (progress lines elided)

Successfully installed wordcount-0.1.0

wordcount

3
```

The `-e` install registers the project in the environment while leaving
the source in `src/` — change `core.py`, and the next import sees the
change with no reinstall. The `[project.scripts]` table then materializes
as a real command: `wordcount` calls `wordcount.cli:main`, which prints
the word count of `hello brave world` — `3`. And because the package is
installed, pytest still passes from the project root
(`1 passed in 0.01s`), with `pythonpath = ["src"]` covering the
development case where you have not installed yet.

Publishing is the same wheel with a destination: upload `dist/*.whl` to
a package index (PyPI uses trusted publishing or an API token), and
`python -m pip install wordcount` works for everyone else. The order of
operations never changes — declare in `pyproject.toml`, build, install,
test — and every step of it is a command you have now run.

## Where this shows up in real projects

1. **Every repository you join** — the `src/` + `tests/` +
   `pyproject.toml` skeleton is the first thing to recognize; a new
   contributor should be able to clone, create a venv, run
   `python -m pip install -e .` and get green tests in five minutes.
2. **Continuous integration** — the same three commands gate every
   merge: `python -m pytest -q`, `ruff check .`,
   `ruff format --check .`; their exit codes are the review policy.
3. **Bug reproduction** — "works on my machine" resolves to a venv
   difference: recreate the environment from `requirements.lock.txt`,
   run the failing test, and the bug either appears or it was the
   environment.
4. **Upgrades and audits** — `python -m pip list` and `pip freeze`
   answer "what is actually installed", `pyproject.toml` answers "what
   did we promise", and the gap between them is where outages start.
5. **Small scripts that grew** — the moment a script acquires a
   dependency and a second person, it gets a directory, a venv and one
   test; the layout costs nothing and the alternatives cost a weekend.

## Common mistakes

- **Installing into the system Python.** Everything works locally and
  breaks for the next person; `pip` and `python` may even disagree.
  Fix: a venv per project, always `python -m pip`, verify with
  `sys.prefix != sys.base_prefix`.
- **Committing `.venv/`.** Enormous, machine-specific, and it shadows
  real code in reviews. Fix: `.gitignore` it on the first commit.
- **Running tests against the wrong copy of the code.** Without `src/`,
  imports resolve from the working directory and you test a stale file.
  Fix: `src/` layout plus `pythonpath = ["src"]` or an editable install.
- **Tests that pass alone and fail together.** State leaking through
  module globals, environment variables or files. Fix: `monkeypatch`
  for mutations, fixtures with `yield` for teardown, fresh `tmp_path`
  per test.
- **Only testing the happy path.** The error branch of §17.5's `divide`
  ships untested until it fires at 3 a.m. Fix: `pytest.raises` for
  every exception you raise on purpose.
- **Reading pytest's dots, not its exit code.** Scrolled-past failures
  merge. Fix: gate CI on the exit code, and use `-q` so the summary is
  the last line you see.
- **Dependencies not written down.** `pip freeze` after the fact
  captures a mess. Fix: declare floors in `pyproject.toml`, exact
  versions in a lock file, from the first day.
- **Formatting by hand or with two formatters.** Style debates in
  review, churn in diffs. Fix: `ruff format` once, then
  `ruff format --check .` in CI so nobody re-argues it.
- **Skipping editable installs.** Editing `src/` while Python imports
  an old copy from `site-packages` looks like haunted code. Fix:
  `python -m pip install -e .` and confirm with `wordcount --help`-style
  smoke runs.

## Practice

Work these in one directory, in order; each builds on the last.

1. **Lay out the project.** Recreate §17.1's tree with §17.4's
   `pyproject.toml`, `src/wordcount/core.py` and a `test_core.py`, then
   run `python -m pytest -q` from the root.
   **Observe:** `1 passed` — with `pythonpath = ["src"]` the import
   resolves to `src/wordcount`, and deleting the `pythonpath` line makes
   the same run fail with `ModuleNotFoundError`: proof the setting, not
   luck, is doing the work.
2. **Prove the environment boundary.** Create `.venv`, run the
   `sys.prefix != sys.base_prefix` check inside it and outside it, then
   `python -m pip install pytest` with the venv active.
   **Observe:** `True` inside, `False` outside — one directory decides
   which interpreter every subsequent `python` command means.
3. **Break a test on purpose.** In §17.5's `divide` file, change
   `test_fraction` to expect `3.6`, run `python -m pytest -q`, read the
   `>` and `E` lines, then fix the expectation and rerun with `-k
   fraction`.
   **Observe:** `assert 3.5 == 3.6` with the source line attached and
   `+ where 3.5 = divide(7, 2)` underneath, then
   `1 failed, 2 deselected in ...` under `-k fraction`, then
   `1 passed` once the expectation is back to `3.5` — the same loop CI
   runs, in miniature.
4. **Expand with parametrize.** Run §17.6's first block, then add rows
   `(0, 0, 0)` and `(2, -2, 0)` to the parametrize list.
   **Observe:** `3 passed` becomes `5 passed` without writing a new
   test function — the count moves with the data, which is the argument
   for parametrizing edge cases.
5. **Watch isolation restore itself.** Run §17.6's monkeypatch block,
   then add a third test that asserts
   `os.environ.get("APP_MODE") == "test"` and rerun.
   **Observe:** `1 failed, 2 passed` with
   `assert None == 'test'` — the value existed only while `test_mode`
   ran; monkeypatch's teardown removed it before the next test
   started. Then delete the `monkeypatch.setenv(...)` line and rerun:
   `ERROR ... KeyError: 'APP_MODE'` instead of a failure — the fixture,
   not the assertion, was doing the work.
6. **Make ruff argue with you.** Copy §17.7's `app.py`, add an unused
   `import sys` and a `print("debug")` you forget to delete, run
   `ruff check`, then `--fix`, then `ruff format` and
   `ruff format --check`.
   **Observe:** one `F401` auto-fixed and the rest reported, `1 file
   reformatted`, then `All checks passed!` and `1 file already
   formatted` — the two subcommands converge on the same clean state.
7. **Build and install your own.** Run §17.8's sequence in the project
   from exercise 1: `python -m pip install build`, `python -m build`,
   `python -m pip install -e .`, then type the `wordcount` command and
   rerun pytest.
   **Observe:** `Successfully built wordcount-0.1.0.tar.gz and
   wordcount-0.1.0-py3-none-any.whl`, `Successfully installed
   wordcount-0.1.0`, the command printing `3`, and `1 passed` — the
   full path from a directory of files to a program somebody else can
   run.

## Questions

1. What three problems does a virtual environment solve, and what do
   `sys.prefix` and `sys.base_prefix` return inside one versus outside?
   Why does the doc spell installs as `python -m pip` rather than
   `pip`?
2. What is the difference between the `>=` floors in
   `pyproject.toml`'s `[project].dependencies` and the exact pins you
   get from `python -m pip freeze`, and which belongs in an application
   versus a library?
3. Name the four jobs of §17.4's `pyproject.toml` by table, and explain
   what `[project.scripts]`'s `wordcount = "wordcount.cli:main"`
   produces after `pip install -e .`. What does the `tomllib` block
   demonstrate about config-as-data?
4. Describe pytest's collection rule for test functions and what
   `python -m pytest -q` prints when all three of §17.5's tests pass.
   Then walk through the failure output line by line: what do `>`, `E`,
   `+ where` and the short summary each tell you?
5. Why does `pytest.raises(ZeroDivisionError, match="cannot divide")`
   belong in the test file rather than a bare `try`/`except`? What does
   the exit code of pytest have to do with CI gating, and what does `-k`
   do?
6. Compare fixtures, parametrize and monkeypatch: one sentence each on
   the problem it solves, plus how a `yield` fixture arranges teardown
   and why `test_env_not_leaked` passes in §17.6.
7. What do `ruff check` and `ruff format` each answer, and why did
   `--fix` leave `F841` behind after fixing `F401`? What is the purpose
   of `ruff format --check` in CI, and where do both read their
   configuration from?
8. Explain the sdist/wheel distinction and what `[build-system]` has to
   do with `python -m build`. What does an editable install change about
   how imports resolve, and what is the full sequence from a fresh
   checkout to a runnable `wordcount` command?

## Answers

1. A venv solves version conflicts between projects, pollution of the
   system interpreter, and "works on my machine" drift by giving each
   project its own `site-packages`. Inside one, `sys.prefix` points at
   `.venv` while `sys.base_prefix` still points at the base
   installation, so `sys.prefix != sys.base_prefix` is `True`; outside
   both are equal and it is `False`. Installs are spelled
   `python -m pip` because a bare `pip` executable can belong to a
   different interpreter than the `python` running your code — the
   mismatch behind "installed it, still `ModuleNotFoundError`".
2. `>=` is a minimum version: it leaves room for newer releases, which
   is what a library wants so users can resolve it against current
   dependencies. `pip freeze` writes exact versions (`requests==2.34.2`)
   reproducing precisely what you tested, which is what an application
   needs to rebuild the same environment next year. Rule of thumb:
   floors in a library's `pyproject.toml`, pins in an application's
   lock file.
3. `[build-system]` says how to build the package (setuptools backend);
   `[project]` holds metadata, supported Python and dependency floors;
   `[project.scripts]` maps command names to `module:function`;
   `[tool.*]` configures pytest and ruff. After `pip install -e .`, the
   scripts table produces an executable `wordcount` that calls
   `wordcount.cli:main` — verified by the command printing `3`. The
   `tomllib` block proves config is plain data: the same file pip,
   pytest and ruff parse can be read by any script, so documentation
   and tool behavior cannot drift.
4. pytest collects module-level functions named `test_*` (and classes
   named `Test*`) and runs them; §17.5's three pass and print
   `... [100%]` and `3 passed in 0.01s`. In the failure output, `>`
   marks the assertion line that executed, `E` lines are pytest's
   rewritten explanation — `assert 5 == 6` shows both sides and
   `+ where 5 = add(2, 3)` shows how the value was produced — and the
   short summary names the failed test id for fast scrolling. The exit
   code is nonzero on any failure, which is what CI checks; `-k typo`
   runs only tests whose names match the pattern and reports the rest
   as deselected.
5. `pytest.raises` *asserts the exception occurred* — if `divide(1, 0)`
   returns instead of raising, the test fails; a bare `try`/`except`
   that swallows or ignores the outcome proves nothing. It also gives
   `match=` to check the message and reports unexpected exceptions as
   failures. pytest's exit code (0 only when everything passed) is the
   machine-readable contract CI gates on, and `-k` filters tests by
   substring so you can iterate on one failure without running the
   suite.
6. **Fixtures** provide shared setup (and teardown) by injecting
   values into tests, removing duplication and state leaks;
   **parametrize** expands one function into many tests, one per data
   row, so adding cases costs a tuple; **monkeypatch** changes an
   environment variable, attribute or file for one test and restores it
   automatically. A `yield` fixture runs everything before the `yield`
   as setup and everything after as teardown — `path.unlink()` runs even
   when the test fails. `test_env_not_leaked` passes because monkeypatch
   removed `APP_MODE` when the first test finished, proving isolation
   between tests, not just within them.
7. `ruff check` answers "is anything wrong" (unused imports, unused
   variables, real defects); `ruff format` answers "does it look
   consistent" (spacing, quoting, line breaking). `--fix` left `F841`
   because deleting an assignment can change behavior when the
   expression has side effects — ruff marks it unsafe and requires an
   explicit `--unsafe-fixes` to apply. `ruff format --check` exits
   nonzero with a diff instead of rewriting files, which is exactly
   what CI needs; both tools read `[tool.ruff]` from `pyproject.toml`,
   so one declaration configures every machine.
8. The sdist (`.tar.gz`) is the source tree packaged for downstream
   building; the wheel (`.whl`) is pre-packaged code ready to drop into
   an environment. `python -m build` invokes the backend declared in
   `[build-system]` to produce both. An editable install points imports
   at `src/` in place, so edits are visible immediately without
   reinstalling. The full sequence: clone, create `.venv`, activate,
   `python -m pip install -e .`, `python -m build`, run `wordcount`
   (prints `3`), `python -m pytest -q` (`1 passed`).

## What you know now

- A project has a shape — `src/` for the package, `tests/` for the
  tests, `pyproject.toml` at the root — and each part exists to stop a
  specific class of surprise: wrong imports, shipped test files,
  configuration drift.
- Virtual environments isolate dependencies per project, and
  `sys.prefix != sys.base_prefix` is the programmatic proof you are in
  one; `python -m pip` guarantees the pip you run belongs to the
  python you run.
- Dependencies are declared, not remembered: `>=` floors for libraries
  in `pyproject.toml`, exact pins for applications from
  `pip freeze`, and one `pip install -r` to rebuild an environment.
- `pyproject.toml` is four jobs in one file — build system, project
  metadata and scripts, pytest settings, ruff settings — readable as
  data with `tomllib`.
- pytest runs `test_*` functions with plain `assert`, rewrites
  assertions to explain failures, exits nonzero on failure so CI can
  gate on it, and selects with `-k`.
- Fixtures, parametrize and `monkeypatch` are the isolation kit:
  shared setup with `yield` teardown, data-driven cases, and
  mutations that undo themselves — the difference between tests that
  pass in a suite and tests that only pass alone.
- `ruff check` finds defects, `ruff format` settles style, both read
  the same config file, and `--check` modes are what CI enforces.
- Shipping is a sequence: build an sdist and wheel, install editable
  for development, expose a command through `[project.scripts]`, and
  keep the exit codes of pytest and ruff green.

## Closing

That is the course: seventeen chapters from "what is a variable" to a
built wheel with your name on it. The through-line never changed —
Python is names for objects, objects with protocols, protocols that
frameworks read, and tools that let you verify all of it before someone
else does. What to do now: keep `scratch.py` open and build three small
things you actually use (a CLI, a web scraper, a library with tests),
read the standard library source when the docs run out — `inspect` and
`functools` reward it directly — and never let a repository sit without
a venv, a test file and `ruff` in its CI. Everything else in this book
is details you can look up; the habit of making your code prove itself
is the part worth keeping.
