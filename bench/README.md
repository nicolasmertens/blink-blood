# How to reproduce the measurements

For the data and tables see [RESULTS.md](RESULTS.md). There are two
questions here. What does it cost to get a particular answer from a local
HTML string? What happens when we isolate one actual Blink algorithm from
the rest of Chrome? The first comparison includes all the features each
program has to load. The second isolates a decoder with different runtime
and adapter code. Neither experiment predicts the cost of a new browser
with complete Chromium compatibility.

## Run locally

Use a normal Linux x86-64 account with a working browser sandbox. Follow
[the setup and verification instructions](../docs/TESTING.md). Use a
processor with x86-64-v3 for the C++ reference flags. The extra tools are
Clang++ with C++20 and the standard C++ headers, GNU `time` at
`/usr/bin/time`, `strip`, `taskset` and readable Linux process accounting
for your own workers and their descendants. If a browser child cannot be
measured, the run fails. Keep browser protections enabled.

```sh
export CHROME=/path/to/chrome-headless-shell-linux64/chrome-headless-shell
make fixtures
make verify verify-small
taskset -pc $$
# Substitute one allowed logical CPU for 6 in both commands.
make native CPU=6
make benchmark CPU=6
make report
cat build/RESULTS.md
```

`make benchmark` writes `build/browser.json`. `make native` writes
`build/native.json`. `make report` requires a full set of captures. For a
short smoke test use `taskset -c 6 node bench/run.mjs --quick` after both
readers are built. It writes `build/smoke.json` separately.

Check the published numbers without running a browser or downloading inputs.

```sh
python3 bench/report.py bench/data/browser.json bench/data/native.json | cmp - bench/RESULTS.md
```

## Static page tasks

[fixture.mjs](fixture.mjs) generates a bird atlas with 8, 128 or 1,024
articles. A page contains a title, description, landmarks, headings, links,
formatting, character references and hidden spans. All HTML is local,
script-free and generated from fixed strings. The four tasks are distinct.

| Task | Blood | Chrome Headless Shell |
| --- | --- | --- |
| `links` | Parse and list raw hrefs and text. | Parse with DOMParser, query all matching anchors and read the same fields. |
| `snapshot` | Parse and apply the documented agent reading policy. | Apply a separate JavaScript implementation of the policy to a new inert DOM. |
| `innertext` | Parse, resolve the supported styles and collect text. | Write the synthetic page into an empty live document and read `document.body.innerText`, including the layout work needed by the getter. |
| `lookup` | Keep a parsed document with the optional ID index. Return the first matching element ID. | Keep an inert DOM and a map of elements to document-order IDs. Use `querySelector` and return the same ID. |

Lookup loads one page and rotates selectors for eight different articles
near the end. Parsing, building the ID map and the first query are included
in the first-answer time. Warm requests send just the selector and command.
The other tasks rotate eight different, equal-length documents and parse a
fresh page on every request. Pages and responses are checked for distinct
variants to catch stale answers.

[run.mjs](run.mjs) starts a separate Node client and a fresh worker per
trial. It cycles through all six worker orders, changing the starting
order by workload. There are seven trials per worker and workload. Workers
run sequentially on the same logical CPU. Each trial observes the first
answer, six more warmup requests, then 25 timed requests. File caches are
left alone. First-answer latency measures process startup with ordinary
OS caching, including Chrome profile creation and reference function setup.
It excludes spawning the common Node client and preparing fixtures. Each
fresh Chrome worker has an empty profile and a single offline tab.

[trial.mjs](trial.mjs) uses the same Node clock and includes outgoing
serialization, local pipes, the actual operation, return transport and
parsing the returned JSON. The reader uses newline-delimited JSON. Chrome
uses a DevTools pipe with a function registered once. It returns serialized
JSON through the protocol. This extra protocol work is part of the task
cost. There is no network, screenshot, external stylesheet or page script.

Validation happens outside request timing. The driver serializes the
returned values in the common Node client and compares SHA-256 digests of
every input variant and every full answer. It checks the loaded page and
element count for lookup. A changed binary, different payload, wrong
answer, wrong browser revision or missing sample fails the run. Byte counts
refer to the HTML and the common JSON answer, excluding transport framing.

### Memory and aggregation

The sampler enumerates children of every thread below the worker and reads
`/proc/PID/smaps_rollup`. It includes Chrome renderer, utility and zygote
processes. It omits the same Node caller on both sides. Proportional set
size (PSS) counts private pages in full and shared resident pages in
proportion to their use. Private memory is Private_Clean plus Private_Dirty.
Measurements are taken after the first response, after warming, midway
through the timed series and at its end. These are snapshots. They can miss
short peaks and depend on other processes sharing libraries on the machine.

Reported warm latency is the median of seven per-worker medians. P95 uses
the nearest rank in each worker and then the median across workers.
Startup, PSS and private values are medians across the seven trials.
[Raw application data](data/browser.json) retain microseconds, KiB,
process counts, executable hashes and input and answer hashes.

## Native character-reference comparison

[The reference generator](../tools/native_reference.py) checks the source
manifest and stages the original Blink entity parser and prefix search
namespaces with their license headers. [adapter.cc](adapter.cc) provides a
cursor over complete input, the required string and vector operations, a
name table from the pinned CSV and UTF-8 output. It does not link the full
renderer. [main.blood](main.blood) calls the native Blood decoder directly.
The C++ reference is confined to this experiment.

[native.mjs](native.mjs) builds three inputs of at least 128 KiB. They
cover prose, a mixture of numeric, named and malformed references and all
2,231 named spellings. Both programs read the same bytes once and decode
128 times, alternating text and attribute rules. Both return a running sum
of lengths and sampled bytes and the complete final output. Separate probes
compare each context including ambiguous endings. Any byte difference
fails. Seven pairs alternate which implementation runs first. Timings
include `/usr/bin/time`, launch, pipes, all passes, final output and exit.
Here the memory measure is GNU time's maximum RSS for one process. It
counts resident pages differently from PSS. See [the full native
capture](data/native.json) for user and system time and all individual runs.

## Build and environment for this capture

- Source and harness at [e66d86c](https://github.com/nicolasmertens/blink-blood/tree/e66d86c65cf1ff41de8b7e658c1d2f86d24a1027), measured on 2026-12-28.
  A subsequent [diagnostic change](https://github.com/nicolasmertens/blink-blood/commit/f70c938c49f86ba106f0a5b9d20eaf53eb347c31)
  limits the error message when decoder outputs differ. It does not
  change either executable or the timing boundaries.
  [The source record](../docs/UPSTREAM.md) and [setup](../docs/TESTING.md)
  give exact Chromium, compiler and fixture pins.
- AMD EPYC-Rome, Ubuntu 24.04.4 Linux x86-64 host, kernel
  `6.8.0-138-generic`, logical CPU 6, Node v26.14.0. CPU affinity constrains
  scheduling. It does not reserve a physical core or stabilize its frequency.
- Blood 0.0.23 with Clang 23.1.8 on Debian forky/sid. The regular reader
  uses `--release --opt=3`. The compact profile uses `--release --opt=z`.
  Both have the same capabilities and pass the same checks. The decoder uses
  `--release --opt=3`. See the [Makefile](../Makefile) for the complete
  C++20 `-O3 -march=x86-64-v3` command, section collection and strip steps.
- GNU binutils `2.47.50.20261212-1`, libc6 `2.44-7`, libstdc++6
  `17-20261212-2` and time `1.10-0.1`. Both decoder programs ran inside
  the same restricted environment. The Blood executables depend directly
  on libc. The C++ adapter also links libstdc++, libgcc_s and libm.
- The capture ran Blood workers and their Node client inside an already
  started unprivileged, offline container with one CPU and 1 GiB memory.
  Chrome ran sandboxed on the host with the same Node binary and CPU
  affinity, without the container memory cap. The optional `BLOOD_TRIAL`
  hook starts that client's `bench/trial.mjs` with the same arguments.
  Container launch is outside the clock. The default commands use the same
  local environment for both clients. Library versions and process isolation
  can change the results. Repeated measurements will differ.
- Sizes are byte lengths of the exact executable files. Both native builds
  are stripped. The official Chrome binary is used as distributed.
  Shared libraries, resources, profiles, debug files and toolchains are
  excluded. A browser contains many features this reader cannot provide.
  These sizes do not compare equivalent feature sets or installed packages.
