# Measurements

These results describe a single machine and generated HTML. The reader
answers a limited set of static questions. Chromium can also execute
scripts, render pages and interact with them. Those jobs are outside the
experiment. Use the [method and commands](README.md) to reproduce it.

Recorded on AMD EPYC-Rome Processor, linux x64 6.8.0-138-generic,
one logical CPU, Node v26.14.0, Chrome Headless Shell 158.0.8127.88.
All timings are milliseconds. Memory is in MiB (1,048,576 bytes).
Every paired trial checked the input and the complete returned answer.

## Static page tasks

Each column shows the median across seven fresh workers. Warm times are
medians of per-worker medians, after the first request and six warmups.
Memory is the final sampled proportional share of resident memory (PSS)
for the whole worker process tree. It excludes the common Node client.

| Task | HTML bytes | JSON bytes | Blood ms | Small ms | Chrome ms | Blood MiB | Small MiB | Chrome MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| links 8 | 1,966 | 578 | 0.142 | 0.157 | 0.580 | 1.64 | 1.39 | 160.43 |
| snapshot 8 | 1,966 | 2,177 | 0.160 | 0.210 | 1.155 | 1.67 | 1.40 | 169.93 |
| innertext 8 | 1,966 | 598 | 0.157 | 0.161 | 2.389 | 1.66 | 1.43 | 172.95 |
| lookup 8 | 1,966 | 2 | 0.062 | 0.071 | 0.331 | 1.62 | 1.43 | 160.21 |
| links 128 | 28,366 | 8,738 | 0.830 | 1.006 | 2.939 | 1.86 | 1.63 | 177.51 |
| snapshot 128 | 28,366 | 30,368 | 1.170 | 1.447 | 7.749 | 1.95 | 1.76 | 195.07 |
| innertext 128 | 28,366 | 9,358 | 0.961 | 1.270 | 16.156 | 1.94 | 1.75 | 245.07 |
| lookup 128 | 28,366 | 3 | 0.059 | 0.070 | 0.342 | 1.85 | 1.63 | 162.89 |
| links 1,024 | 225,486 | 69,666 | 5.880 | 7.894 | 25.618 | 3.67 | 3.48 | 237.72 |
| snapshot 1,024 | 225,486 | 242,693 | 8.464 | 11.412 | 60.297 | 4.17 | 3.99 | 266.17 |
| innertext 1,024 | 225,486 | 74,766 | 6.978 | 8.743 | 91.206 | 4.28 | 4.05 | 364.11 |
| lookup 1,024 | 225,486 | 4 | 0.076 | 0.077 | 0.363 | 3.63 | 3.39 | 166.72 |

The number after the task is the article count. Each article adds a
heading, text, link and hidden span. The page also has a footer link.
Blood and Small are the same source built for speed and size respectively.
The first three tasks reparse the HTML on each request. Lookup loads the
page once and then rotates eight selectors, returning one element ID per
request. Chrome uses its own querySelector and innerText implementations.

### Startup, tail latency and memory

First includes worker setup and the first complete answer, with normal
operating-system file caching. P95 is the median of seven per-worker
95th percentiles. Private memory is Private_Clean plus Private_Dirty.
Samples do not measure peak use. All per-request timings and all four
samples per worker are in [the application capture](data/browser.json).

| Task and worker | First ms | Warm p95 ms | First PSS MiB | Final private MiB |
| --- | ---: | ---: | ---: | ---: |
| links 8 / Blood | 7.401 | 0.337 | 1.64 | 0.94 |
| links 8 / Small | 6.545 | 0.305 | 1.39 | 0.70 |
| links 8 / Chrome | 223.219 | 1.311 | 158.77 | 75.22 |
| snapshot 8 / Blood | 7.338 | 0.348 | 1.66 | 0.95 |
| snapshot 8 / Small | 7.614 | 0.405 | 1.39 | 0.68 |
| snapshot 8 / Chrome | 231.133 | 2.562 | 162.73 | 82.97 |
| innertext 8 / Blood | 7.237 | 0.373 | 1.65 | 0.96 |
| innertext 8 / Small | 7.321 | 0.408 | 1.42 | 0.69 |
| innertext 8 / Chrome | 224.538 | 5.187 | 165.81 | 80.53 |
| lookup 8 / Blood | 6.950 | 0.234 | 1.62 | 0.89 |
| lookup 8 / Small | 6.881 | 0.266 | 1.43 | 0.68 |
| lookup 8 / Chrome | 232.298 | 0.917 | 160.14 | 73.73 |
| links 128 / Blood | 6.954 | 1.645 | 1.86 | 1.21 |
| links 128 / Small | 6.794 | 1.693 | 1.63 | 0.90 |
| links 128 / Chrome | 267.966 | 4.096 | 160.31 | 91.10 |
| snapshot 128 / Blood | 8.214 | 1.761 | 1.89 | 1.24 |
| snapshot 128 / Small | 7.890 | 2.037 | 1.70 | 1.04 |
| snapshot 128 / Chrome | 252.627 | 11.094 | 167.48 | 107.95 |
| innertext 128 / Blood | 7.348 | 1.570 | 1.85 | 1.22 |
| innertext 128 / Small | 7.129 | 1.908 | 1.66 | 1.03 |
| innertext 128 / Chrome | 245.975 | 20.405 | 169.19 | 152.91 |
| lookup 128 / Blood | 9.394 | 0.240 | 1.85 | 1.11 |
| lookup 128 / Small | 8.094 | 0.247 | 1.63 | 0.89 |
| lookup 128 / Chrome | 247.860 | 0.823 | 162.82 | 76.50 |
| links 1,024 / Blood | 15.217 | 6.792 | 3.66 | 3.00 |
| links 1,024 / Small | 15.999 | 9.958 | 3.47 | 2.77 |
| links 1,024 / Chrome | 295.864 | 43.339 | 166.25 | 150.73 |
| snapshot 1,024 / Blood | 19.617 | 10.487 | 4.08 | 3.46 |
| snapshot 1,024 / Small | 22.048 | 13.706 | 3.90 | 3.25 |
| snapshot 1,024 / Chrome | 328.733 | 91.632 | 181.60 | 179.09 |
| innertext 1,024 / Blood | 14.360 | 8.397 | 3.87 | 3.53 |
| innertext 1,024 / Small | 18.246 | 10.167 | 3.64 | 3.36 |
| innertext 1,024 / Chrome | 330.331 | 129.505 | 193.39 | 270.92 |
| lookup 1,024 / Blood | 13.884 | 0.219 | 3.63 | 2.88 |
| lookup 1,024 / Small | 14.560 | 0.232 | 3.39 | 2.69 |
| lookup 1,024 / Chrome | 276.085 | 0.934 | 166.63 | 80.46 |

## A single native kernel

The smaller experiment links the original Blink character-reference
decoder and prefix search to a C++ adapter. The Blood executable calls
the port directly. Both read the same input once and decode it 128
times, alternating text and attribute rules. Entries are medians of seven
runs. GNU time reports the peak resident set (RSS) of one process.
This memory metric is different from the application PSS above.

| Pattern | Input bytes | Blood ms | C++ ms | Blood peak MiB | C++ peak MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| prose | 131,130 | 11.923 | 14.890 | 2.00 | 3.98 |
| mixed | 131,097 | 134.594 | 185.265 | 2.00 | 3.88 |
| names | 147,721 | 316.443 | 377.437 | 2.00 | 3.85 |

See the [native capture](data/native.json) for all measurements. The
C++ adapter and the Blood program use different support libraries.
The kernel comparison does not estimate full browser performance.

## Executable sizes

These are the files executed in the trials, without resources, shared
libraries, browser profiles, toolchains or the Node client. The two
decoder sizes illustrate why runtime features and linkage matter.

| Program | Bytes | MiB |
| --- | ---: | ---: |
| Blood | 777,040 | 0.741 |
| Small | 547,808 | 0.522 |
| Chrome | 216,759,632 | 206.718 |
| Blood decoder | 193,080 | 0.184 |
| C++ decoder | 59,640 | 0.057 |
