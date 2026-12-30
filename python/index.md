---
layout: default
title: Python
parent: Home
nav_order: 3
has_children: true
permalink: /python/
---

# Python — from zero to dangerous

Python is the language that got more people programming than any other: scripts,
data science, backends, ML pipelines, glue code that holds companies together.
The syntax you can learn in an afternoon. The mental models — names versus
objects, mutability, the iterator protocol, decorators and the data model, what
the GIL actually does to your threads — take longer, and they're what separate
people who can write a script from people who can read a traceback and know
exactly what broke.

This is the complete path, basic to advanced. Read in order the first time.

## The path

### Foundations

1. **[What Python actually is](01-what-python-actually-is.md)** — where the
   interpreter comes in, what bytecode and `.pyc` files are, and why "dynamic"
   is a different axis than "strong".
2. **[Types and variables](02-types-and-variables.md)** — names are labels,
   not boxes; the built-in types you'll actually use; truthiness; and the
   mutable-default-argument trap you will hit in your first month.
3. **[Operators and expressions](03-operators-and-expressions.md)** — `/` vs
   `//`, `is` vs `==`, chained comparisons, the walrus operator, and operator
   overloading that makes `2 ** 3` and `Point + Vector` the same idea.
4. **[Control flow](04-control-flow.md)** — `if`/`elif`, `for` over anything,
   `while`, `break`/`continue`/`else`, and structural pattern matching.

### Objects

5. **[Sequences and strings](05-sequences-and-strings.md)** — `list`, `tuple`,
   `str`, slicing, f-strings, and the mutability line that decides what can go
   in a set or a dict key.
6. **[Classes and objects](06-classes-and-objects.md)** — `__init__`, `self`,
   properties, dataclasses, `__slots__`, and how to build a class that stays
   immutable.
7. **[Inheritance and polymorphism](07-inheritance-and-polymorphism.md)** —
   `super()`, the MRO, duck typing, abstract base classes, and when subclassing
   is the wrong tool.
8. **[Protocols and composition](08-protocols-and-composition.md)** —
   structural typing with `Protocol`, `Enum`, and the
   composition-over-inheritance argument with the receipts.

### Doing real work

9. **[Exceptions and context managers](09-exceptions-and-context-managers.md)**
   — the hierarchy, `try`/`except`/`else`/`finally`, custom exceptions,
   `with`, and the difference between handling an error and swallowing it.
10. **[Dicts, sets, and collections](10-dicts-sets-and-collections.md)** —
    `dict` ordering guarantees, `set` algebra, `defaultdict`/`Counter`/
    `deque`, and which container to reach for and why.
11. **[Functions and lambdas](11-functions-and-lambdas.md)** — default
    arguments, `*args`/`**kwargs`, closures, first-class functions, and
    `lambda` used where it belongs.
12. **[Iterators and generators](12-iterators-and-generators.md)** — the
    protocol under every `for` loop, `yield`, generator pipelines, and
    laziness as a design tool.
13. **[Files and serialization](13-files-and-serialization.md)** — text vs
    bytes, `pathlib`, `json`/`csv`, context managers around I/O, and getting
    data out of your program and back in.

### The advanced layer

14. **[Concurrency and asyncio](14-concurrency-and-asyncio.md)** — threads,
    the GIL, `threading`/`concurrent.futures`, `asyncio`, and the deadlocks
    you can see coming.
15. **[Decorators and metaprogramming](15-decorators-and-metaprogramming.md)**
    — writing decorators, `functools`, descriptors, and where the framework
    magic you use every day actually lives.
16. **[Typing and introspection](16-typing-and-introspection.md)** — type
    hints that the checker actually believes, `inspect`, `getattr`, and
    reading objects at runtime.
17. **[Testing and packaging](17-testing-and-packaging.md)** — `venv`, `pip`,
    `pyproject.toml`, `pytest`, `ruff`, and the project layout that keeps a
    codebase alive.

## Suggested rhythm

Read a chapter with a scratch file open beside you — a single `scratch.py` you
rerun after every example. Every chapter has a Practice section with things to
run and break on purpose. That loop is the whole trick.

When a chapter says *"the gotcha that bites everyone"* — believe it. Those
boxes exist because the author got bitten by each one, most of them twice.
