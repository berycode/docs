---
layout: default
title: Concurrency and asyncio
parent: Python
nav_order: 14
---

# Concurrency and asyncio

A program that waits on a socket, a disk or a slow API is doing nothing while
it waits; concurrency is how you get that time back. Python gives you three
tools for it — threads, processes and coroutines — and the interesting part
is not the syntax but knowing which one you are actually holding: what the
GIL does to your threads, why a lock you forgot is a hang you will debug at
2 a.m., and why `asyncio` code that blocks the loop behaves worse than the
threads you replaced. This chapter covers `threading`, the GIL, the
deadlocks you can see coming, `concurrent.futures`, `asyncio` from
coroutine to event loop, and the rules for choosing between them. Keep
`scratch.py` open; every output is in the comments, and every example
finishes in well under a second.

## 14.1 Threads: a second call stack

A thread is an independent flow of control inside the same process: same
memory, same objects, different stack. You hand `threading.Thread` a
function and call `start()`, which asks the OS for a new thread and returns
immediately — the function runs concurrently with whatever you do next:

```python
import threading

def worker():
    print("worker: running in", threading.current_thread().name)

t = threading.Thread(target=worker, name="pool-1")
print("main: before start,", threading.active_count(), "threads")
t.start()                       # returns at once; worker runs in parallel
t.join()                        # blocks until worker finishes
print("main: after join,", threading.active_count(), "threads")

# Output: main: before start, 1 threads
#         worker: running in pool-1
#         main: after join, 1 threads
```

The one method you must know is `join()`: without it, the main thread can
reach the end of the script and the interpreter exits, killing worker
threads that never ran to completion. With it, the main thread waits —
which is also why `join()` is the tool for making output deterministic.
`active_count()` is back to 1 after the join because the worker is gone; a
daemon thread (created with `Thread(..., daemon=True)`) is cut off the
moment the main thread exits, which is fine for background pings and wrong
for anything that writes a file.

Ordering is the first thing threads break: two workers appending to a list
finish in whichever order the OS schedules them. Make assertions about the
*content*, never the order, unless you added a `join()`:

```python
import threading

results = []

def square(n):
    results.append(n * n)

threads = [threading.Thread(target=square, args=(i,)) for i in range(4)]
for t in threads:
    t.start()
for t in threads:
    t.join()
print(sorted(results))          # sorted: the order of appends is not yours

# Output: [0, 1, 4, 9]
```

When you need an exact interleaving — in tests, or to reproduce a bug —
`threading.Event` gives it to you: one thread sets it, another waits on
it, and the handshake pins the order down:

```python
import threading

started = threading.Event()
release = threading.Event()

def worker():
    print("worker: running")
    started.set()
    release.wait()              # park until main says go
    print("worker: finishing")

t = threading.Thread(target=worker)
t.start()
started.wait()
print("main: worker is mid-run")
release.set()
t.join()
print("main: worker is done")

# Output: worker: running
#         main: worker is mid-run
#         worker: finishing
#         main: worker is done
```

That output is guaranteed on every run: each line waits on a happens-before
edge the events created. `Event` is the scalpel; `Lock` (§14.3) is the
hammer you will use daily.

## 14.2 The GIL, honestly

CPython has one **global interpreter lock**: at any instant, only one
thread executes Python bytecode, even on a 16-core machine. The lock exists
because reference counting must stay consistent, and it means two different
things for two different kinds of work:

```python
import sys

print(sys._is_gil_enabled())    # False on a free-threaded build (3.13t+)

# Output: True
```

- **I/O-bound work releases the GIL.** While a thread sleeps in
  `time.sleep`, reads a socket or waits on disk, other threads run. Threads
  are the right tool for I/O, and the speedup is close to linear.
- **CPU-bound pure-Python work does not.** Two threads computing primes
  still take roughly the sum of their times: the GIL hands the interpreter
  back and forth and both finish at about the pace of one. Processes
  (§14.8) or a free-threaded build fix that; more threads do not.

A third fact matters for correctness rather than speed: the GIL is *not*
held for the whole duration of an operation. It can be released between
bytecodes, and `counter += 1` is three steps — read, add, store. A thread
switch between the read and the store silently drops an increment, which is
the next section's subject. The GIL makes some races rarer than on other
platforms; it never makes shared state safe.

## 14.3 Shared state and the lock you forgot

All threads share one heap, so every list, dict and attribute is visible to
all of them. A **race condition** is a result that depends on interleaving.
You can force one deterministically with events — two "increments" where
the second overwrites the first:

```python
import threading

balance = 100
read_done = threading.Event()
write_done = threading.Event()

def withdraw():
    global balance
    snapshot = balance          # read 100
    read_done.set()
    write_done.wait()           # let deposit run to completion first
    balance = snapshot - 50     # write 50 — deposit's +50 is gone

def deposit():
    global balance
    read_done.wait()
    balance = balance + 50      # write 150
    write_done.set()

t1 = threading.Thread(target=withdraw)
t2 = threading.Thread(target=deposit)
t1.start()
t2.start()
t1.join()
t2.join()
print(balance)                 # expected 100, got 50

# Output: 50
```

The real world reproduces this without events: `balance = balance + 1` in
two threads loses updates constantly, and the bug survives every
single-threaded test you own. The fix is a **lock** — one thread at a time
inside the critical section:

```python
import threading

lock = threading.Lock()
counter = 0

def bump():
    global counter
    for _ in range(10_000):
        with lock:             # acquire on entry, release on every exit
            counter += 1

threads = [threading.Thread(target=bump) for _ in range(4)]
for t in threads:
    t.start()
for t in threads:
    t.join()
print(counter)

# Output: 40000
```

Four threads, ten thousand increments each, exact total — because no two
threads were ever inside `counter += 1` at the same time. Always spell a
lock as `with lock:` (chapter 09's context manager): a bare `lock.acquire()`
with an exception between it and `release()` leaks the lock and hangs every
other thread forever. `threading.RLock()` is the reentrant variant — the
same thread may acquire it twice without deadlocking itself — which you
need only when a locked function calls another locked function:

```python
import threading

r = threading.RLock()
with r:
    with r:                    # same thread: allowed
        print("reentered")
lock = threading.Lock()
lock.acquire()
print(lock.acquire(blocking=False))   # False: already held, no wait
lock.release()

# Output: reentered
#         False
```

One rule separates safe from sorry: **never mutate shared state outside a
lock**. `list.append` happens to be atomic in CPython today, but anything
of the shape `x = x + 1`, `d[k] += 1` or a read-then-write pair is a
check-then-act across two steps, and the GIL can switch between them.

## 14.4 Deadlocks you can see coming

A deadlock needs exactly four conditions, and the only one you control is
circular wait: thread 1 holds lock A and wants B, thread 2 holds B and
wants A, and both wait forever. You can watch it happen without hanging
your script by using `acquire(timeout=...)`, which returns `False` instead
of waiting:

```python
import threading

lock_a = threading.Lock()
lock_b = threading.Lock()
a_held = threading.Event()
b_held = threading.Event()
results = []

def worker1():
    lock_a.acquire()                    # takes A first
    a_held.set()
    b_held.wait()
    ok = lock_b.acquire(timeout=0.1)    # B is held by worker2
    results.append("w1 got b: " + str(ok))
    lock_a.release()

def worker2():
    a_held.wait()
    lock_b.acquire()                    # takes B first — opposite order!
    b_held.set()
    ok = lock_a.acquire(timeout=0.1)    # A is held by worker1
    results.append("w2 got a: " + str(ok))
    lock_b.release()

t1 = threading.Thread(target=worker1)
t2 = threading.Thread(target=worker2)
t1.start()
t2.start()
t1.join()
t2.join()
print(sorted(results))

# Output: ['w1 got b: False', 'w2 got a: False']
```

Both acquisitions timed out: each thread held the lock the other needed,
and neither would ever release it. The output is sorted because the two
threads append in whichever order they win the race. Swap the ordering
problem out and the whole class of bugs goes with it — acquire locks in a
**consistent global order** everywhere:

```python
import threading

lock_a = threading.Lock()
lock_b = threading.Lock()
log = []

def worker(name):
    with lock_a:                # everyone takes A, then B
        with lock_b:
            log.append(name)

threads = [threading.Thread(target=worker, args=(n,)) for n in ("t1", "t2")]
for t in threads:
    t.start()
for t in threads:
    t.join()
print(sorted(log))

# Output: ['t1', 't2']
```

Four habits keep deadlocks from reaching production: acquire in one
documented order; never hold a lock while calling code you do not own
(callbacks, `join()`, another lock); prefer one coarse lock over three fine
ones when contention is low; and put a `timeout=` on acquisitions that
might wait on an external party, turning a permanent hang into a logged
failure. The same rules apply to the `asyncio.Lock` of §14.7 — an await
inside a critical section is a yield point, and yields are where other
tasks move.

## 14.5 `concurrent.futures`: threads with a results API

`threading` gives you start and join and nothing else: return values,
exceptions and completion order are your problem. `concurrent.futures`
adds the pieces you always end up writing — a pool, a handle per task, and
a result method that re-raises worker exceptions in your thread:

```python
from concurrent.futures import ThreadPoolExecutor, as_completed
import time

def fetch(name):
    time.sleep(0.05)
    return name.upper()

with ThreadPoolExecutor(max_workers=3) as pool:
    futures = [pool.submit(fetch, n) for n in ("a", "b", "c")]
    results = sorted(f.result() for f in as_completed(futures))
    print(results)

with ThreadPoolExecutor(max_workers=2) as pool:
    for r in pool.map(fetch, ("x", "y")):   # results in input order
        print("map", r)

# Output: ['A', 'B', 'C']
#         map X
#         map Y
```

`submit()` returns a `Future` immediately; `as_completed()` yields each
one as it finishes, which is what you want when tasks take different times
— here the sorted comprehension sidesteps the fact that completion order
is not deterministic. `map()` is the ordered form: input order out, lazy,
like the builtin `map` (chapter 12) but threaded. The `with` block waits
for every submitted task and shuts the pool down, so nothing escapes the
block unfinished.

Exceptions travel instead of vanishing in a thread you never look at:

```python
from concurrent.futures import ThreadPoolExecutor

def boom():
    raise ValueError("bad input")

with ThreadPoolExecutor(max_workers=1) as pool:
    fut = pool.submit(boom)
    try:
        fut.result()           # re-raises here, in your thread
    except ValueError as e:
        print("ValueError:", e)
    print("done:", fut.done())

# Output: ValueError: bad input
#         done: True
```

A worker crash becomes an ordinary `except` at `result()` — the same
discipline as chapter 09, moved one thread over. Note that `fut.done()` is
`True` only after the task finished; polling it in a loop is a worse
version of `as_completed()`.

For CPU-bound work the pool has a sibling, `ProcessPoolExecutor`, which
runs your function in a real second process — no GIL, real cores, and on
Windows a price: the worker re-imports your module, so everything that
*creates* processes must sit under the `if __name__ == "__main__":` guard
from chapter 01:

```python
from concurrent.futures import ProcessPoolExecutor

def square(n):
    return n * n

if __name__ == "__main__":
    with ProcessPoolExecutor(max_workers=2) as pool:
        print(list(pool.map(square, range(5))))

# Output: [0, 1, 4, 9, 16]
```

Drop that guard on Windows and the child process imports the module,
starts a fresh pool, imports again — recursion until the machine gives up.
Keep the guard; it costs one line.

## 14.6 `asyncio`: one thread, many tasks

`asyncio` throws out threads. One thread, one event loop, and functions
that *voluntarily* hand control back at `await` points. An `async def`
function is a **coroutine function**; calling one does not run it — it
builds a coroutine object that `asyncio.run()` schedules:

```python
import asyncio

async def work():
    return 42

coro = work()
print(type(coro).__name__, asyncio.iscoroutine(coro))
print(asyncio.run(coro))

# Output: coroutine True
#         42
```

Forget the `await` and the coroutine is created, never scheduled, then
garbage-collected with a `RuntimeWarning` — the function body simply never
runs. The `async`/`await` pair marks where the loop may switch tasks.
Schedule two tasks and watch them interleave at their awaits:

```python
import asyncio

async def fetch(name):
    print("start", name)
    await asyncio.sleep(0)     # yield: the loop may run someone else
    print("end", name)
    return name.upper()

async def main():
    a = asyncio.create_task(fetch("a"))
    b = asyncio.create_task(fetch("b"))
    print("both scheduled")
    print(await a, await b)

asyncio.run(main())

# Output: both scheduled
#         start a
#         start b
#         end a
#         end b
#         A B
```

Three facts fall out of that block. `create_task()` schedules a coroutine
and returns at once — before `await a`, both tasks exist, so `start a`
and `start b` run before either `end`. The interleaving happens only at
`await`, never in the middle of a plain function: unlike a thread, your
task keeps the interpreter until it awaits. And `await task` gives back
the task's return value, so results come home the same way as
`futures.result()`.

`asyncio.gather()` runs several coroutines concurrently and returns their
values **in argument order**, whatever the timing — the deterministic
form of `as_completed()`:

```python
import asyncio

async def fetch(name, delay):
    await asyncio.sleep(delay)
    return name

async def main():
    results = await asyncio.gather(
        fetch("a", 0.02), fetch("b", 0.01), fetch("c", 0.015))
    print(results)
    try:
        await asyncio.wait_for(fetch("slow", 1), timeout=0.05)
    except TimeoutError:
        print("timed out")

asyncio.run(main())

# Output: ['a', 'b', 'c']
#         timed out
```

`gather` preserves order even though `b` finished first in real time, and
`wait_for` is how you put a deadline on something that might never come
back — it cancels the inner coroutine and raises `TimeoutError` (the
builtin; `asyncio.TimeoutError` has been an alias since 3.11).

## 14.7 Async in practice: don't block the loop

The event loop is one thread running your tasks one at a time. Any call
that blocks — `time.sleep`, a synchronous HTTP client, a big `json.loads`
— freezes *every* task in the program. The proof is one word: `await`
instead of a plain call:

```python
import asyncio
import time

async def blocking():
    print("blocking: start")
    time.sleep(0.05)          # freezes the loop for everyone
    print("blocking: end")

async def quick():
    print("quick: start")
    await asyncio.sleep(0.01)
    print("quick: end")

async def main():
    await asyncio.gather(blocking(), quick())

asyncio.run(main())

# Output: blocking: start
#         blocking: end
#         quick: start
#         quick: end
```

With `time.sleep`, `quick` cannot even *start* until `blocking` finishes —
0.05 s of the loop gone, and in a web server that is every in-flight
request. Swap the first coroutine's `time.sleep(0.05)` for
`await asyncio.sleep(0.05)` and the order becomes `blocking: start /
quick: start / quick: end / blocking: end`: both start immediately and
the short one finishes first. The rule: **every** long operation inside a
coroutine must be an await on an async-aware API, or be pushed off the
loop entirely with `asyncio.to_thread()`, which runs blocking code in a
worker thread and resumes your coroutine when it returns:

```python
import asyncio

def blocking_io(n):           # a real blocking library call
    return n * 2

async def main():
    result = await asyncio.to_thread(blocking_io, 21)
    print(result)

asyncio.run(main())

# Output: 42
```

Cross-thread work gets the same shape as §14.5 but with async-aware
synchronization: `asyncio.Lock` for mutual exclusion (acquired in
creation order, so no circular wait), and `asyncio.Queue` for
producer/consumer where the consumer awaits items instead of polling:

```python
import asyncio

async def produce(q):
    for i in range(3):
        await q.put(i)
    await q.put(None)         # sentinel: end of stream

async def consume(q):
    total = 0
    while True:
        item = await q.get()
        if item is None:
            break
        total += item
    return total

async def main():
    q = asyncio.Queue()
    prod = asyncio.create_task(produce(q))
    print("total", await consume(q))
    await prod

asyncio.run(main())

# Output: total 3
```

The queue decouples producer from consumer and gives each side a natural
backpressure point — `await q.put()` on a full queue, `await q.get()` on
an empty one — with no lock at all, because only one thread ever touches
it.

## 14.8 Choosing a model

The choice is one question — *what are you waiting for?* — with a
three-line answer:

1. **CPU-bound, pure Python** → `ProcessPoolExecutor` (§14.5) or a
   free-threaded build. Threads will not help; the GIL serializes the work.
2. **I/O-bound, tens of things** → threads. Blocking calls release the
   GIL, `with ThreadPoolExecutor()` gives you results and exceptions, and
   you write ordinary straight-line code.
3. **I/O-bound, thousands of things, or one long-lived server** →
   `asyncio`. One thread scales to thousands of connections because a
   parked task costs a few kilobytes, not a stack; the cost is that every
   library in the path must be async-aware, and one blocking call stalls
   everything.

Two footnotes save rewrites later. Mixing is legal and common: an async
server that runs a blocking database driver calls it through
`asyncio.to_thread()` (§14.7) rather than inlining it. And across all
three, the shared-state rules are identical — a process pool copies its
arguments, so it dodges most races by construction, but threads and
coroutines share everything, which is why the lock discipline of §14.3,
spelled with chapter 09's `with`, is the price of admission.

## Where this shows up in real projects

1. **Web servers and scrapers** — one connection per request under
   `asyncio` in FastAPI/aiohttp, or a `ThreadPoolExecutor` around a
   synchronous HTTP client; `gather` fanning out N API calls instead of N
   sequential round trips.
2. **Background work** — a `threading.Thread` or `concurrent.futures`
   pool for previews, uploads and thumbnails, with `join()` before
   shutdown so the last write is not killed at exit.
3. **Data pipelines** — `ProcessPoolExecutor.map` over chunks of a
   dataset when the work is CPU-heavy, threads when each step is a
   `requests` call or a SQL query.
4. **Tests of concurrent code** — `Event` handshakes to reproduce an
   interleaving deterministically, `join()` before every assertion, and
   no `sleep()`-based "probably done" in sight.
5. **Everything with a lock** — caches, counters, rate limiters: one
   documented acquisition order, `with lock:` spelling, `timeout=` on
   anything that can wait on the outside world.

## Common mistakes

- **Never joining threads.** The interpreter exits and workers are killed
  mid-write; tests pass locally and lose data in production. Fix: `join()`
  every non-daemon thread before asserting or exiting.
- **Forgetting the `__main__` guard with processes.** On Windows the child
  re-imports your module and spawns pools recursively. Fix: all
  pool creation under `if __name__ == "__main__":`.
- **Shared mutable state without a lock.** `counter += 1` loses updates
  and the failure never reproduces in a single-threaded test. Fix: mutate
  inside `with lock:`, or hand the work to a queue where one consumer owns
  the state.
- **Inconsistent lock order.** A→B in one function, B→A in another is a
  deadlock waiting for the right timing. Fix: one global order, documented
  where the locks are created.
- **Holding a lock across foreign code.** A callback, a `join()` or a
  network call inside a critical section can wait on something that needs
  your lock. Fix: narrow the section; release before calling out.
- **Blocking the event loop.** `time.sleep` or a sync HTTP call inside a
  coroutine freezes every task in the server. Fix: `await asyncio.sleep`,
  async-native libraries, or `asyncio.to_thread()` for the stragglers.
- **`async def` without `await` on the call.** The coroutine is created
  and dropped; the body never runs, often with only a `RuntimeWarning`.
  Fix: `await coro()` — or `create_task()` when you mean to run it in the
  background.
- **Assuming threads make Python faster.** For pure-Python CPU work the
  GIL means two threads ≈ one thread. Fix: processes for compute, threads
  for I/O, and measure before claiming a speedup.
- **Asserting on thread output order.** The scheduler owns the order;
  your assertion flakes on a slower machine. Fix: `join()` first, then
  assert on sorted content or counts.

## Practice

Work these in one scratch file, breaking each on purpose first.

1. **Start, join, observe.** Run §14.1's first block, then delete the
   `t.join()` and rerun a few times.
   **Observe:** `worker: running in pool-1` between the two main lines
   with the join — the worker's print is bracketed by main's; without it,
   `main: after join` runs immediately and can print before the worker
   does, or the script can exit while the worker never runs at all. Same
   code, opposite order: that is the join contract.
2. **Force a race.** Run §14.3's balance block, then add `with lock:`
   around both threads' reads and writes of `balance`.
   **Observe:** `50` — one increment vanished — then `100` with the lock:
   the events made the interleaving reproducible, which is exactly what a
   flaky bug in production is not.
3. **Watch a deadlock time out.** Run §14.4's two-lock block, then change
   worker2 to take `lock_a` before `lock_b` (same order as worker1) and
   remove the timeouts.
   **Observe:** `['w1 got b: False', 'w2 got a: False']` from the
   opposite-order version — both threads stuck — versus both threads
   completing cleanly once the order matches. Then break worker1 alone
   back to the other order and confirm one side still hangs.
4. **Pool results and exceptions.** Run §14.5's `as_completed` block,
   then swap `sorted(...)` for a plain list comprehension and run it
   three times; make `boom()` raise `TypeError` instead.
   **Observe:** `['A', 'B', 'C']` every time from the sorted version,
   shuffled order from the unsorted one, and the same exception class
   surfacing at `fut.result()` — worker failures are not swallowed.
5. **The interleave you asked for.** Run §14.6's `create_task` block,
   then replace `await asyncio.sleep(0)` with `time.sleep(0.01)` inside
   `fetch`.
   **Observe:** `start a / start b / end a / end b` at the `await` —
   tasks switch only where you yield — then a serialized
   `start a / end a / start b / end b` with the blocking sleep: one
   task hogs the loop exactly like §14.7 shows.
6. **Blocking versus awaiting.** Run §14.7's gather block twice —
   `time.sleep` in the first coroutine, then `await asyncio.sleep` in
   both — timing each with `time.perf_counter()`.
   **Observe:** the blocking version prints `quick: start` only after
   `blocking: end`, and its total is at least 0.06 s; the awaiting
   version finishes in about 0.05 s with `quick: end` in the middle. The
   difference is the whole argument for async.
7. **Queues and threads.** Rebuild §14.7's producer/consumer with
   `queue.Queue` and two threads (§14.1), using `None` as the sentinel,
   then push 10 000 items and time both versions.
   **Observe:** `total 3` and the same total from both — the API shape
   (`put`/`get`, sentinel, join) carries across, while the thread version
   pays for the GIL and the async version pays for await overhead; for
   this size neither matters, which is the point of measuring.

## Questions

1. What is the difference between `start()` and calling the target
   function directly, and what does `join()` guarantee? Why can a script
   with no `join()` print its final line before a worker has run?
2. State what the GIL does to CPU-bound threads versus I/O-bound threads,
   and quote the `sys._is_gil_enabled()` output from §14.2. Why does
   `counter += 1` remain racy even though the GIL exists?
3. Walk through §14.3's balance block: which read overwrites which write,
   and why does the final `balance` equal 50 instead of 100? Then explain
   exactly what `with lock:` guarantees and what `RLock` adds over `Lock`.
4. List the four conditions a deadlock needs and identify which one
   §14.4's demo violates on purpose. What output proves both threads were
   stuck, and what does the consistent-order fix change?
5. Compare `ThreadPoolExecutor.submit()`, `as_completed()`, `map()` and
   `Future.result()` — when is each the right call? Where do a worker's
   exceptions appear, and what does `fut.done()` tell you?
6. Why does calling an `async def` function not run its body? Using
   §14.6's output, explain why both `start` lines precede both `end`
   lines, and how `asyncio.gather` differs from `as_completed` in the
   order it returns results.
7. What goes wrong when `time.sleep(0.05)` appears inside a coroutine
   (§14.7)? Give the two fixes and explain why `asyncio.to_thread` does
   not block the loop even though it runs blocking code.
8. Give the one-question decision rule for choosing processes, threads or
   asyncio, and state why the `if __name__ == "__main__":` guard is
   mandatory for process pools on Windows but optional for thread pools.

## Answers

1. `start()` asks the OS for a new thread and returns immediately; the
   target runs concurrently on that stack. Calling it directly runs it
   inline — no concurrency at all. `join()` blocks the caller until the
   thread's target has finished, which is what makes "worker printed
   before main" a guarantee (§14.1) instead of a coin flip: without the
   join, main races the worker to the next `print`, and if main reaches
   the end of the script the interpreter shuts down and kills workers
   that have not finished.
2. The GIL lets exactly one thread execute Python bytecode at a time, so
   CPU-bound pure-Python threads split one core and finish at roughly the
   time of one; I/O-bound threads release the GIL while waiting, so they
   run in parallel and scale nearly linearly. §14.2 prints `True` on a
   standard build (a free-threaded 3.13t+ build prints `False`). The GIL
   can be dropped between bytecodes, and `counter += 1` is read-add-store
   across several bytecodes — a switch between read and store loses the
   increment, so shared mutation still needs a lock.
3. `withdraw` reads 100 into `snapshot`, `deposit` runs its `+50` and
   writes 150, then `withdraw` writes `snapshot - 50 = 50` — the
   deposit's result is overwritten, so the two operations net 50 instead
   of 100. `with lock:` guarantees mutual exclusion: exactly one thread
   executes the body at a time, and the lock is released on every exit
   path including exceptions. `RLock` additionally allows the *same*
   thread to acquire it repeatedly without self-deadlocking, which a
   plain `Lock` refuses (`acquire(blocking=False)` returns `False` when
   already held).
4. Mutual exclusion, hold-and-wait, no preemption, and circular wait. The
   demo violates circular wait on purpose: worker1 takes A then wants B,
   worker2 takes B then wants A. The sorted output
   `['w1 got b: False', 'w2 got a: False']` proves both timed-out
   acquisitions — neither thread could proceed. The fix makes every thread
   acquire in one global order (A, then B), so one thread always gets
   both and circular wait cannot form.
5. `submit(fn, *args)` schedules one task and returns a `Future`
   immediately — use it for a handful of discrete jobs. `as_completed()`
   yields futures as they finish — use it when you want to act on each
   result the moment it exists. `map(fn, iterable)` is the ordered, lazy,
   `map`-shaped form — use it when input order of results matters.
   `result()` blocks for the value and **re-raises the worker's exception
   in the calling thread**, which is where `boom()`'s `ValueError`
   surfaces (§14.5). `done()` only reports whether the future has
   finished; polling it is a worse `as_completed()`.
6. `async def` produces a coroutine object; only `asyncio.run()` /
   `await` / `create_task()` schedules it, so a bare call runs nothing.
   In §14.6 both tasks are created before the first `await` point — each
   runs up to `await asyncio.sleep(0)`, prints its `start`, and yields —
   so `start a` and `start b` precede both `end` lines. `gather` returns
   results in **argument order** (`['a', 'b', 'c']` even though `b`
   finished first), while `as_completed` yields in **completion order** —
   deterministic content versus earliest-available results.
7. `time.sleep` holds the interpreter and never yields, so the loop
   cannot schedule anyone else: `quick` cannot even start until
   `blocking` ends, and every other task in a real server stalls with it.
   The fixes are to `await asyncio.sleep(...)` when the wait itself is
   the operation, or to move the blocking call off the loop with
   `asyncio.to_thread(fn, ...)` — which runs it on a worker thread (the
   GIL is released during the wait) and resumes your coroutine when it
   returns, keeping the loop free the whole time.
8. Ask what you wait for: CPU-bound pure Python → processes (or a
   free-threaded build) because the GIL serializes thread work; I/O-bound
   with a moderate number of waiters → threads, since I/O releases the
   GIL and the code stays straight-line; I/O-bound at high count or a
   long-lived server → asyncio, because parked tasks are cheap but every
   library must be async-aware. Process pools re-import the module in
   each Windows child, so without the `if __name__ == "__main__":` guard
   the child re-creates the pool and recurses forever; thread pools never
   re-import, so the guard costs nothing and protects nothing there.

## What you know now

- A thread is a second call stack over the same heap: `start()` launches,
  `join()` waits and makes ordering deterministic, `Event` handshakes
  force exact interleavings, and daemon threads die with the process.
- The GIL serializes Python bytecode: I/O-bound threads release it and
  scale, CPU-bound threads do not — and because it can drop between
  bytecodes, `counter += 1` stays racy without a lock.
- Shared mutable state needs a lock: `with lock:` for mutual exclusion,
  `RLock` for reentrancy, one global acquisition order, no foreign code
  inside a critical section — and `timeout=` turns a would-be hang into a
  `False`.
- `concurrent.futures` is `threading` with results: `submit`/`as_completed`
  for unordered completion, `map` for ordered, `result()` for values and
  re-raised exceptions, `ProcessPoolExecutor` plus the `__main__` guard
  for real parallel compute.
- `asyncio` is one thread with voluntary yields: calling an `async def`
  creates a coroutine, `run()` schedules it, tasks switch only at `await`,
  `gather` preserves argument order, and `wait_for` puts a deadline on
  anything.
- Blocking is the cardinal async sin: `time.sleep` inside a coroutine
  freezes every task; the fixes are async-native awaits,
  `asyncio.to_thread()`, and the queue/lock primitives that keep state on
  one loop.
- The choice is one question — what are you waiting for? — answered with
  processes for compute, threads for moderate I/O, asyncio for
  high-count I/O, with `to_thread` as the bridge between worlds.

Next: Decorators and metaprogramming — chapter 15: writing decorators,
`functools`, descriptors, and where the framework magic you use every day
actually lives.
