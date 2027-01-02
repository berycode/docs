---
layout: default
title: Exceptions and context managers
parent: Python
nav_order: 9
---

# Exceptions and context managers

Everything in Python that can fail does so by raising an object, and every
object you raise lands in one hierarchy rooted at `BaseException`. This
chapter walks that hierarchy, the four clauses of a `try` statement and
the order they run in, how to add your own exceptions to the family, the
`with` statement that turns cleanup into a promise instead of a chore —
and the line that separates *handling* an error from *swallowing* it,
which is the difference between a system you can debug and one that lies
to you. Keep `scratch.py` open; the tracebacks in the comments are the
lesson.

## 9.1 The hierarchy you are catching into

Every exception is an object, every object is an instance of a class, and
the classes form a tree. Start at the top:

```
BaseException
├── SystemExit            (sys.exit)
├── KeyboardInterrupt     (Ctrl-C)
├── GeneratorExit         (generator close)
└── Exception             (everything you normally catch)
    ├── ArithmeticError   (ZeroDivisionError, OverflowError)
    ├── LookupError       (KeyError, IndexError)
    ├── OSError           (IOError, FileNotFoundError)
    ├── TypeError, ValueError, StopIteration
    ├── AttributeError, RuntimeError, ImportError
    └── your classes: AppError → PaymentError → ...
```

The first split matters most: **`Exception` is not the root.**
`SystemExit`, `KeyboardInterrupt` and `GeneratorExit` sit directly under
`BaseException`, which is why `except Exception` lets them through:

```python
import sys

try:
    sys.exit(3)
except Exception:
    print("caught by Exception")
except BaseException as e:
    print("caught by BaseException:", type(e).__name__)

# Output: caught by BaseException: SystemExit
```

That is the design: a program should still be able to quit when you press
Ctrl-C, no matter how much `except Exception` a codebase has accumulated.
Catching `BaseException` (or a bare `except:`) forfeits that, so it is
almost always wrong outside of top-level supervisors and `finally` blocks.

The second split tells you *what went wrong*, and it is the reason to
catch narrow classes: `except LookupError` catches both `KeyError` and
`IndexError`, `except ValueError` catches every "you gave me a value I
can't use", and `except OSError` catches the whole family of operating
system failures. Read the tree the way you read `cls.__mro__` from
[chapter 07](07-inheritance-and-polymorphism.md) — from the specific leaf
up to `Exception` — and choose the highest class that still describes the
failure you know how to deal with.

## 9.2 `try` / `except` / `else` / `finally`

A `try` statement has four clauses, and they run in an order that is
worth memorizing because it decides where your code lives:

```python
def parse_ratio(text):
    try:
        num, den = text.split("/")
    except ValueError:
        return "bad format"
    else:
        try:
            return int(num) / int(den)
        except ZeroDivisionError:
            return "zero denominator"
    finally:
        print("checked", text)

print(parse_ratio("3/4"))
print(parse_ratio("x"))
print(parse_ratio("1/0"))

# Output: checked 3/4
#         0.75
#         checked x
#         bad format
#         checked 1/0
#         zero denominator
```

The rules the output demonstrates:

- **`try`** holds the risky code and nothing else. Keep it short: the
  narrower the block, the narrower the `except` can be.
- **`except`** runs only when the `try` raised something it matches, and
  it owns the recovery — this function answers `"bad format"` instead of
  propagating.
- **`else`** runs only when the `try` completed *without* an exception.
  Moving `int(num) / int(den)` into `else` (as above) means its
  `ZeroDivisionError` is not caught by a handler written for
  `split("/")`'s failures — each clause sees exactly the exceptions it
  was written for. `else` is the clause people skip, and skipping it is
  how a broad `except` ends up hiding bugs it was never meant to see.
- **`finally`** runs *always*: success, failure, `return`, `break`,
  `continue` — on every path out of the `try` statement. It is for
  cleanup that must happen regardless of outcome, and it runs before the
  function actually leaves.

Because `finally` runs on the way out, it can also ruin your day from
there:

```python
def h():
    try:
        return 1
    finally:
        return 2

print(h())

# Output: 2   (Python 3.14 also warns: SyntaxWarning: 'return' in a 'finally' block)
```

The `return` in `finally` discards the value `try` was returning — and
the same applies to an exception: a `raise` in `finally` replaces
whatever was propagating, which is legal but rarely intended. The rule:
**`finally` cleans up, it does not decide.** Put returns and raises in
`try`, `except` or `else`, and leave `finally` with the resource
handling.

## 9.3 Catching the right exception

The failure mode of `try` is not that it fails to catch — it is that it
catches too much. Four rules keep the catching honest.

**Catch the narrowest class that covers the failure you handle.** You
know what you are recovering from, so name it: `except FileNotFoundError`
for a missing file, `except ValueError` for a parse, `except KeyError`
for a missing key. A bare `except Exception` around a block of thirty
lines will happily swallow your own `NameError` from a typo and report it
as "the operation failed".

**Order matters: subclass before base.** Handlers run top to bottom and
stop at the first match:

```python
def classify(err):
    try:
        raise err
    except KeyError:
        return "missing key"
    except LookupError:
        return "lookup failed"
    except Exception:
        return "something else"

print(classify(KeyError("k")))            # Output: missing key
print(classify(IndexError()))             # Output: lookup failed
print(classify(ValueError("v")))          # Output: something else
```

`KeyError` before `LookupError` — reverse them and the first handler
never fires for `KeyError`, because the base class matches first. Tuples
cover siblings without nesting:

```python
try:
    ...
except (TypeError, ValueError) as err:
    ...
```

**A bare `except:` catches everything, including the reasons to stop:**

```python
import sys

try:
    sys.exit(0)
except:
    print("bare except swallowed the exit")

# Output: bare except swallowed the exit
```

The same block would eat `KeyboardInterrupt` mid-loop, so a program
becomes impossible to interrupt and a `sys.exit` becomes a suggestion. If
you truly mean "any exception", write `except Exception:` — it is one
word of explicit intent that still lets Ctrl-C through.

**`except` is for exceptions you handle; everything else should
propagate.** An `except` block that catches an exception and then does
nothing useful (§9.6) is worse than no `try` at all: the crash became a
mystery. When in doubt, delete the `except`, watch the traceback, and
learn what actually happens before deciding what to do about it.

## 9.4 Raising, chaining, and custom exceptions

`raise` creates the exception where the problem is; `except` decides what
it means where it is caught. Between those two moments you should keep
the evidence, and Python's chaining does it for you:

```python
class AppError(Exception):
    """Base for every error this application raises."""

class PaymentError(AppError):
    def __init__(self, msg, code):
        super().__init__(msg)
        self.code = code

def pay():
    try:
        raise ValueError("card number looks wrong")
    except ValueError as e:
        raise PaymentError("payment failed", 402) from e

try:
    pay()
except AppError as e:
    print("caught:", e, e.code, "| caused by:", type(e.__cause__).__name__)

# Output: caught: payment failed 402 | caused by: ValueError
```

`raise ... from e` records the original as `__cause__`, so the traceback
ends with *"The above exception was the direct cause of..."* instead of
losing why the translation happened. Omit `from` and Python still chains
implicitly through `__context__` — visible as *"During handling of the
above exception, another exception occurred"* — but explicit `from` is
what you write when the new exception is a *consequence* of the old one.
Two variants worth knowing: `raise ... from None` sets the cause to
`None` and suppresses the implicit chain (for deliberately hiding an
implementation detail), and a bare `raise` inside `except` re-raises the
current exception with its traceback intact, which is what you want when
you log and then pass the problem on.

The custom hierarchy above is the pattern: one base (`AppError`) for the
family, subclasses for categories (`ConfigError`), leaves for specific
failures (`MissingKey`). Each leaf can carry structured data — `e.code`
here, `e.key` in chapter 08's example — while `except AppError` still
catches the lot. Three habits keep it useful:

1. **Subclass `Exception`, not `BaseException`.** A library exception
   that inherits from `BaseException` escapes every `except Exception` in
   the caller's code, including the ones meant to clean up and continue.
2. **Keep the message human and the data structured.** `str(e)` should
   say what failed in words; the fields (`code`, `key`, `status`) are
   what code branches on — never parse your own messages.
3. **Put the family in one module** (`errors.py`) so handlers can import
   the base without importing the code that raises it, and so the tree is
   readable in one screen.

At the boundary of a library, translate: catch your internal failure and
raise *your* public exception from it, so callers depend on `AppError`
rather than on the `ValueError` some dependency chose this week. That is
the same composition argument as chapter 08 — one slot, one contract.

## 9.5 `with`: the context manager protocol

Cleanup in `try`/`finally` works, but it separates the resource from its
release across ten lines of boilerplate that every call site must
remember. The `with` statement collapses it into a promise: whatever
happens inside the block, the exit runs.

`with` is not magic — it is a protocol with two methods, and you can write
one:

```python
class Conn:
    def __enter__(self):
        print("connect")
        return self

    def __exit__(self, exc_type, exc, tb):
        print("disconnect", "error: " + str(exc) if exc else "clean")
        return False            # False: let exceptions propagate

with Conn() as c:
    print("query")

try:
    with Conn():
        raise ValueError("bad query")
except ValueError as e:
    print("propagated:", e)

# Output: connect
#         query
#         disconnect clean
#         connect
#         disconnect error: bad query
#         propagated: bad query
```

The contract, exactly:

- `__enter__` runs on entry; whatever it **returns** becomes the name
  after `as` (and if you don't need it, skip the `as`).
- `__exit__` runs on every way out — normal, exception, `return` —
  receiving the exception's type, value and traceback. `None` when there
  is none.
- **`__exit__` returning a truthy value swallows the exception.** Return
  `False` (or `None`) and it propagates; return `True` and the `with`
  block finishes as if nothing happened. Returning `True` by accident is
  a silent bug that turns failures into empty results — the runtime
  version of swallowing, §9.6.

Because the order is nested, exits run in reverse:

```python
class A:
    def __enter__(self): print("A in"); return self
    def __exit__(self, *e): print("A out"); return False

class B:
    def __enter__(self): print("B in"); return self
    def __exit__(self, *e): print("B out"); return False

with A(), B():
    print("body")

# Output: A in
#         B in
#         body
#         B out
#         A out
```

Exactly like nested `try`/`finally` — which is what the statement is
sugar for. For one-off resources you do not want to write a class for,
the standard library ships generators-as-managers:

```python
from contextlib import contextmanager

@contextmanager
def temp(value):
    print("enter")
    try:
        yield value
    finally:
        print("exit")

with temp(5) as v:
    print("body", v)

# Output: enter
#         body 5
#         exit
```

Code before `yield` is `__enter__`, the yielded value goes to `as`,
code after `yield` (in the `finally`) is `__exit__`. The decorator turns
a generator into a context manager and keeps the cleanup guaranteed even
if the body raises. Two pre-built ones you will use constantly:
`contextlib.suppress(FileNotFoundError)` for best-effort cleanup, and
`contextlib.close_it`/`closing(obj)` for anything with a `close()` method
and no `__enter__`. Files, locks, sockets, transactions, `tempfile` —
every resource with an acquire and a release belongs in a `with`.

## 9.6 Handling versus swallowing

This is the chapter's headline distinction, and it is a moral one. An
exception means *something went wrong and the program knows it*. Handling
is deciding what that means: recover into a defined state, translate into
a higher-level exception, re-raise for someone upstream, or abort with the
error reported. **Swallowing is making the exception stop existing
without any of those things happening.**

The three classic swallows:

```python
def read_config(path):
    try:
        return load(path)
    except Exception:
        return {}          # caller cannot tell "empty file" from "broken file"
```

```python
try:
    do_something()
except:
    pass                  # no record, no state change, no way to debug
```

```python
def handle():
    try:
        raise ValueError("bad token")
    except ValueError as e:
        print(e)              # printed once, then execution continues as if fine

handle()
# Output: bad token
```

All three destroy the same information: *what failed, where, and why*.
The caller sees a normal return value, the log is empty, and the bug
resurfaces three layers away as "the data was missing" — which is now a
lie, because the data was never missing, it was rejected. The fix is not
"never catch"; it is to make every handler do one of four things:

1. **Recover** with a state the caller can rely on — and only when the
   failure and the fallback are genuinely interchangeable. Returning `{}`
   is fine if "no config" and "empty config" really mean the same thing
   downstream; it is a bug if they do not.
2. **Translate** — `raise PaymentError(...) from e` (§9.4), so the
   failure keeps its history and gains a name the caller understands.
3. **Re-raise** after recording: log it, then `raise` so the decision
   belongs to someone with more context.
4. **Abort cleanly** — let it propagate to a top-level handler that
   reports and exits nonzero.

Recording matters as much as the decision, because the traceback is the
evidence. Logging inside the handler keeps it:

```python
import logging

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("app")

def parse(text):
    try:
        return int(text)
    except ValueError:
        log.exception("could not parse %r", text)
        return None

print(parse("12"), parse("x"))

# Output: ERROR app: could not parse 'x'
#         Traceback (most recent call last): ... ValueError: invalid literal ...
#         12 None
```

`log.exception` is `log.error(..., exc_info=True)`: the message, then the
full traceback, into the log — while `print(e)` throws the traceback
away. Here `return None` is defensible because the caller of `parse`
treats `None` as "unreadable" and the log tells you *why*. Change the
contract and it becomes a swallow.

The legitimate uses of silence are narrow: cleanup that is genuinely
best-effort (`contextlib.suppress` around a `close()`), an `except
KeyboardInterrupt` at the top level that exits 130, and tests that assert
an exception is raised. In all three, the silence is the point and it is
local. Everywhere else: **an `except` block that does nothing visible is
a bug you have not met yet.**

## 9.7 Translate, retry, give up

Three patterns cover most real handling, and each one keeps the original
exception attached.

**Translate** — convert a low-level failure into your domain's language:

```python
def read_number(text):
    try:
        return int(text)
    except ValueError as e:
        raise ValueError(f"config value {text!r} is not an integer") from e

try:
    read_number("many")
except ValueError as e:
    print(e)
    print("caused by:", e.__cause__)

# Output: config value 'many' is not an integer
#         caused by: invalid literal for int() with base 10: 'many'
```

The caller now sees *which setting* was wrong; the traceback still shows
*why* `int()` refused. Both halves of the story survive.

**Retry** — only for failures that are plausibly transient, with a bound:

```python
def connect(attempts=3):
    last = None
    for i in range(1, attempts + 1):
        try:
            if i < 3:
                raise OSError("connection refused")
            return "connected"
        except OSError as e:
            last = e
            print(f"attempt {i} failed: {e}")
    raise RuntimeError("gave up") from last

print(connect())

# Output: attempt 1 failed: connection refused
#         attempt 2 failed: connection refused
#         connected
```

Bounded (three tries, not forever), specific (`OSError`, not
`Exception`), recorded (each failure printed), and when the retries run
out the final `RuntimeError` chains the last failure instead of erasing
it. Retrying `ValueError` — a deterministic failure — would loop three
times and fail the same way, which is why the exception class is the
decision input.

**Give up** — propagate. Most application code should simply not catch:
let the exception climb to a handler at the edge of the program (a web
framework's error middleware, a script's `main()`), where it is logged
with the full traceback and turned into a 500 response or an exit code.
A library that catches everything and returns a default hands every caller
a debugging problem; a library that raises precise exceptions hands them
a diagnosis. Choose the second one — and remember that `with` already
handles the cleanup half of the problem for you, so the only question a
`try` has to answer is *what should happen now*.

## Where this shows up in real projects

1. **Frameworks mapping exceptions to outcomes** — a web framework's
   error middleware catches `NotFound`/`ValidationError` at the edge and
   turns them into HTTP status codes; your code raises, the edge
   translates, and nothing in between prints anything.
2. **`with` around every resource** — files, database transactions,
   `threading.Lock`, `tempfile`, HTTP sessions: the release happens on
   the exception path too, which is exactly the path where manual
   `close()` calls get skipped.
3. **Custom exception trees as an API** — `AppError` raised by the
   package, `except AppError` in the caller, structured fields for
   branching: the public contract of any library you ship.
4. **EAFP in libraries** — chapter 07's ask-forgiveness style is
   exception handling used as design: `try: obj.method() except
   AttributeError: ...` instead of a pre-check.
5. **Logging with `exc_info` and metrics on failure paths** — every
   handler that translates or re-raises logs the original traceback, so
   the alert says which operation failed and why, not just that it did.

## Common mistakes

- **Bare `except:`.** It catches `SystemExit`, `KeyboardInterrupt` and
  `GeneratorExit`, so programs stop being interruptible and `sys.exit`
  stops working. Fix: `except Exception:` at worst, a named class at
  best.
- **Swallowing with `pass` or a default return.** The failure disappears
  with no record, and the caller can't tell error from empty. Fix: one of
  the four outcomes — recover, translate, re-raise, abort — plus a log
  line with the traceback.
- **`print(e)` as error handling.** It drops the traceback, goes to
  stdout, and execution continues as if fine. Fix: `log.exception(...)`
  inside the handler, or re-raise.
- **Catching too broad a block.** One `try` around thirty lines with
  `except Exception` turns your own `NameError` into "operation failed".
  Fix: shrink the `try` to the exact risky calls; move the rest into
  `else`.
- **Handlers in the wrong order.** A base class listed first swallows
  the subclass's specific handler forever. Fix: leaves before branches,
  exactly like `__mro__` reading.
- **Deciding in `finally`.** A `return` or `raise` there discards
  whatever `try` was doing (Python 3.14 warns: `SyntaxWarning: 'return'
  in a 'finally' block`). Fix: `finally` releases resources only.
- **`__exit__` returning truthy by accident.** `return True` swallows
  every exception from the block, so failures become empty results. Fix:
  return `False`/`None` unless swallowing is the documented behavior.
- **Custom exceptions subclassing `BaseException`.** They escape every
  `except Exception` in caller code. Fix: `Exception`, one family base,
  structured fields, one module.
- **Dropping the cause on translation.** `raise PaymentError(msg)`
  without `from e` loses why it happened, and implicit chaining can be
  confusing at a boundary. Fix: `raise ... from e` (or `from None` when
  hiding is deliberate).

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **The four clauses.** Run §9.2's `parse_ratio`, then move
   `int(num) / int(den)` from `else` back into `try`, and add a `print`
   to `finally` that runs on both paths.
   **Observe:** `checked 3/4 / 0.75`, `checked x / bad format`, `checked
   1/0 / zero denominator` — `else` runs only on success, `finally` runs
   always — and with the division back in `try`, a `"1/0"` input changes
   which clause reports it.
2. **The `finally` override.** Run §9.2's `h()`; then replace its
   `return 2` with `raise KeyError("from finally")` and call it inside a
   `try` that catches `ValueError`.
   **Observe:** `2` instead of `1` (with the 3.14 `SyntaxWarning`), and
   after the change the `KeyError` escapes a handler written for
   `ValueError` — the `finally` exception replaced the return entirely.
3. **Handler order.** Run §9.3's `classify`, then swap the `KeyError`
   and `LookupError` handlers; add an `except IndexError` above both.
   **Observe:** `missing key / lookup failed / something else`, then —
   swapped — `KeyError` matches `LookupError` first and both print
   `lookup failed`, which is why leaves come before branches.
4. **What bare except eats.** Run §9.3's `sys.exit(0)` swallow, then
   wrap the same block in a `for` loop and `raise KeyboardInterrupt`
   inside the `try` (raise it, don't press Ctrl-C).
   **Observe:** `bare except swallowed the exit`, then the same handler
   eating `KeyboardInterrupt` — proof that the clause which stops your
   program is the first casualty of a bare `except:`.
5. **Chain and translate.** Run §9.4's `pay()` and §9.7's
   `read_number`; then delete ` from e` and print `e.__cause__` and
   `e.__context__` for both.
   **Observe:** `caused by: ValueError` with `from`, and `None` for
   `__cause__` without it — while `__context__` still holds the original,
   so you can see the difference between an explicit cause and Python's
   implicit chain.
6. **Build a manager.** Run §9.5's `Conn`, the `A()`/`B()` nesting and
   the `temp` generator; then change `Conn.__exit__` to `return True`
   and re-run the `ValueError` block.
   **Observe:** `connect / query / disconnect clean`, the reverse exit
   order `B out` before `A out`, `enter / body 5 / exit` from the
   generator — and after `return True`, the `propagated:` line vanishes:
   the manager swallowed the exception.
7. **Hunt swallows.** Write §9.6's three swallows against a function
   that raises `ValueError("bad token")`; then fix each — `log.exception`
   plus re-raise, `raise ... from e`, and `contextlib.suppress` around a
   deliberate no-op.
   **Observe:** the swallow versions return as if nothing happened (no
   traceback anywhere), while the fixes keep the failure visible: in the
   log, in the chain, or explicitly suppressed by name — never silently.

That loop — raise, catch, read the traceback — is chapter 01's feedback
cycle pointed at failure: every handler is a decision, and the only
unacceptable decision is pretending the exception never arrived.

## Questions

1. Draw the top two levels of the exception tree and explain why
   `SystemExit` is not under `Exception`. What goes wrong when a codebase
   catches `BaseException`, and what does `except Exception` deliberately
   let through?
2. State the four clauses of a `try` statement and the exact condition
   under which each runs. Using §9.2, explain why moving the division
   into `else` changes which handler sees `ZeroDivisionError`.
3. What does a `finally` guarantee, and what happens when it contains a
   `return`? Quote the Python 3.14 warning and say why `finally` should
   never make decisions.
4. Why must subclass handlers be listed before their base classes?
   Show the output for `classify(KeyError("k"))` and `classify(IndexError())`
   and explain what a bare `except:` does to `sys.exit` and Ctrl-C.
5. Explain `raise ... from e`, `from None` and bare `raise`. In §9.4,
   what do `__cause__` and `__context__` hold for `pay()`'s
   `PaymentError`, and what does the caller gain from the `AppError`
   hierarchy plus `e.code`?
6. Write out the context manager contract: what `__enter__` returns,
   what the three arguments to `__exit__` mean, when `__exit__` runs, and
   what a truthy return value does. Why is `@contextmanager` a generator
   in disguise?
7. Define the difference between handling and swallowing an exception,
   list the four legitimate outcomes for a handler, and say why `print(e)`
   counts as swallowing. What makes `return {}` acceptable in one
   function and a bug in another?
8. In §9.7's retry loop, why is the exception class the decision input,
   what makes the loop bounded, and what does the final `RuntimeError`
   preserve? When is letting the exception propagate the better choice?

## Answers

1. The tree starts `BaseException`, with `SystemExit`,
   `KeyboardInterrupt` and `GeneratorExit` as direct children and
   `Exception` as the fourth child containing everything else
   (`LookupError` → `KeyError`/`IndexError`, `ValueError`, `OSError`…).
   `SystemExit` is outside `Exception` so that `sys.exit()` — and Ctrl-C —
   still works in programs full of `except Exception`: catching
   `BaseException` or a bare `except:` forfeits quitting, interrupting
   and generator closing, so a program becomes unkillable from inside.
   `except Exception` is the deliberate middle: it catches real failures
   while letting the three control-flow exceptions through.

2. `try` holds the risky code (runs first, on every attempt); `except`
   runs only when the `try` raised a matching exception; `else` runs only
   when the `try` completed with no exception; `finally` runs on every
   path out — success, failure, `return`, `break`. In §9.2 the division
   sits in `else`, so its `ZeroDivisionError` is handled by the inner
   handler for `"1/0"` and never reaches the `except ValueError` written
   for `split("/")` — each clause sees only the exceptions it was written
   for. Move it into `try` and the outer clause structure no longer
   separates the two failure sources.

3. `finally` guarantees its block runs before the `try` statement is
   left — on success, on failure, and on `return`. A `return` inside it
   discards the value `try` was returning: §9.2's `h()` prints `2`, not
   `1`, and Python 3.14 emits `SyntaxWarning: 'return' in a 'finally'
   block`. A `raise` there replaces an in-flight exception the same way.
   Decisions belong in `try`/`except`/`else`; `finally` exists to release
   resources that must be released no matter what happened.

4. Handlers run top to bottom and stop at the first match, so a base
   class listed first shadows every subclass handler beneath it. With
   `KeyError` before `LookupError`: `classify(KeyError("k"))` returns
   `"missing key"` and `classify(IndexError())` returns `"lookup failed"`
   (its own branch never fires); swap them and both return `"lookup
   failed"`. A bare `except:` matches `BaseException`, so it catches
   `SystemExit` — §9.3's `sys.exit(0)` prints `bare except swallowed the
   exit` instead of exiting — and equally catches `KeyboardInterrupt`,
   making Ctrl-C useless.

5. `raise ... from e` records `e` as `__cause__` (the traceback prints
   "direct cause"); `from None` sets `__cause__` to `None` and suppresses
   the implicit `__context__` chain, deliberately hiding the detail; a
   bare `raise` inside `except` re-raises the current exception with its
   traceback intact. For §9.4's `pay()`, `__cause__` is the `ValueError`
   ("card number looks wrong") and the output confirms it with `caused
   by: ValueError`. The `AppError` hierarchy lets the caller write one
   `except AppError` while `e.code` (402) gives programmatic data to
   branch on, instead of parsing messages.

6. `__enter__` runs on entry and whatever it returns becomes the value
   after `as`; `__exit__` runs on every exit (normal, exception,
   `return`) with the exception's type, value and traceback — `None`
   triplet when there was no exception. A truthy return from `__exit__`
   swallows the exception (the block "succeeds"); `False`/`None`
   propagates it. `@contextmanager` is a generator in disguise: code
   before `yield` is `__enter__`, the yielded value goes to `as`, and
   code after `yield` — inside its `finally` — is `__exit__`, which is
   why cleanup still runs when the body raises.

7. Handling means deciding what the failure means: (1) recover into a
   defined state, (2) translate into a higher-level exception with `from`,
   (3) record and re-raise, or (4) abort cleanly at the edge. Swallowing
   is stopping the exception without any of those: no record, no state
   change, and the caller sees success. `print(e)` swallows because it
   discards the traceback and continues as if fine. `return {}` is
   acceptable when "empty" and "broken" are genuinely equivalent
   downstream (and logged), and a bug when the caller's next step
   silently depends on data that was never loaded.

8. The exception class decides whether retrying can help: `OSError` is
   plausibly transient, `ValueError` is deterministic and would fail the
   same way three times. The loop is bounded — `range(1, attempts + 1)`,
   three tries — and each failure is printed, so retries are visible.
   The final `raise RuntimeError("gave up") from last` preserves the last
   real failure as `__cause__`, so the giving-up point does not erase the
   reason. Propagating is the better choice whenever no handler has a
   defined recovery — most application code should raise precise
   exceptions and let one edge handler log and translate them.

## What you know now

- Every exception is an object in one tree: `Exception` is not the root,
  because `SystemExit`, `KeyboardInterrupt` and `GeneratorExit` sit
  directly under `BaseException` — which is what makes `except Exception`
  safe and bare `except:` dangerous.
- A `try` statement runs its clauses in order — `try`, matching `except`,
  `else` only on success, `finally` always — and `finally` must clean up
  rather than decide, since its `return` or `raise` discards whatever was
  in flight.
- Honest catching is narrow and ordered: leaves before branches like
  `__mro__`, tuples for siblings, `except Exception` instead of bare
  `except:`, and small `try` blocks so each handler sees only what it was
  written for.
- Custom exceptions form a family under one base, subclass `Exception`,
  carry structured fields instead of parseable messages, live in one
  module, and get translated with `raise ... from e` so `__cause__`
  preserves the story.
- `with` is a two-method protocol: `__enter__` provides the value,
  `__exit__` runs on every exit with the traceback, and a truthy return
  from `__exit__` swallows the exception — while `@contextmanager` writes
  the same thing as a generator.
- Handling means recovering, translating, re-raising or aborting — with
  the traceback logged; swallowing means the exception quietly stops
  existing, and `pass`, default returns and `print(e)` are its three
  spellings.
- The practical patterns are translate (`from e`), bounded retry keyed
  on the exception class, and letting it propagate to one edge handler —
  with `with` already owning cleanup.

Next: Dicts, sets, and collections — chapter 10: `dict` ordering
guarantees, `set` algebra, `defaultdict`/`Counter`/`deque`, and which
container to reach for and why.
