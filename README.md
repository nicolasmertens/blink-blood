# Blink in Blood

A small native [Blood](https://github.com/anomalyco/blood) library for reading
saved HTML. Parse once, query elements, read text and links, inspect initial
form controls, position merged table cells and choose responsive image
sources. The same code powers a command-line reader that returns JSON.

This is an experimental port of **parts of Chromium's Blink engine**. The
library builds a static document with scripting off. It has no Chrome process,
JavaScript runtime, network access, rendering window or C++ dependency.
A browser is needed only for the optional comparisons.

On a generated 128-article page, the regular reader returned the same
snapshot as Chrome Headless Shell in **1.17 ms using 1.95 MiB**. Chrome
took **7.75 ms using 195.07 MiB**. These are warm medians and sampled
process memory on one Linux machine. The reader skips the work needed for a
complete browser. [See the method, other page sizes and raw trials](bench/README.md).

## Try it

Use [Blood 0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23),
Clang, GNU Make and `strip` on Linux x86-64. Keep the compiler's accompanying
standard library in its release directory. Blood is pre-alpha. Use a disposable
development environment and public or synthetic input.

```sh
git clone https://github.com/nicolasmertens/blink-blood.git
cd blink-blood
blood --version
make test
make
build/reader snapshot < example/page.html
build/reader innertext < example/page.html
build/reader query 'main a[href]' < example/page.html
make demo
```

Example query result from the supplied page, formatted for readability.

```json
[
  {
    "id": 15,
    "parent": 14,
    "tag": "a",
    "attributes": [{"name": "href", "value": "heron?tab=map&unit=km"}],
    "text": "View map"
  }
]
```

Use `make small` for the size-optimized `build/reader-small`. Both builds
support newline-delimited requests. Each line is a separate document.

```sh
build/reader batch <<'JSONL'
{"op":"ids","input":"<main><a href='map'>Trail</a></main>","selector":"main:has(a[href])"}
{"op":"styled","input":"<style>@media (width < 600px){nav{display:none}}</style><nav>Menu</nav><p>Trail open</p>","width":390}
{"op":"images","input":"<img srcset='s.webp 320w, l.webp 960w' sizes='50vw'>","width":800,"dpr":2}
JSONL
```

## Ask several questions about the same page

A session keeps one document in memory. Load it once and use IDs from one
answer in the next request. The following example returns `{"elements":5}`,
then `[5]`, then `"View map"`. A failed replacement clears the old page.

```sh
build/reader session <<'JSONL'
{"op":"load","input":"<main><a href='map'>View map</a></main>"}
{"op":"ids","selector":"main a"}
{"op":"innertext","id":5}
JSONL
```

## Use the library

The `blink` package in [lib](lib) needs no capabilities. Add that directory to
your Blood workspace and declare `Dep { name: "blink", caps: [] }` in the
calling package. Keep the [license and source notices](docs/UPSTREAM.md)
with the source. [The runnable example](example/main.blood) shows the whole
program, including error handling and output.

```blood
let doc = blink.parse(html)?
let plan = blink.compile_selector("article h2, main a[href]")?
let ids = blink.query_with(doc, plan)
let page = blink.styled_snapshot(doc, blink.Viewport { width: 390.0 })?
```

Elements are numbered in document order from 1. Text lives on one UTF-8 tape.
A node's text content is a borrowed slice. Ordinary markup writes directly
into the index. Markup that needs reparenting can switch to temporary child
lists and flatten the corrected tree at the end.

## How far does it go?

| Task | Use |
| --- | --- |
| Read an article or list links from saved markup | `snapshot`, `text`, `links` |
| Keep paragraph breaks and separate table cells with tabs | `innertext` |
| Find headings, links or controls by CSS | `query`, `ids` |
| Remove content hidden by supported embedded or inline CSS | `styled` and `styles` |
| Inspect forms, table spans and image choices | `controls`, `tables`, `images` |
| Inspect document structure or parser states | `dom`, `tree`, `tokens`, `css` |
| Execute scripts, click, submit, fetch a URL or check pixels | Use a full browser |

The reader never follows URLs. Attribute values and text are data supplied by
the page. A static snapshot can miss content created by JavaScript, a shadow
tree, remote CSS or an iframe. Its names and roles are approximations. It does
not implement a browser accessibility tree, a full style or layout engine,
painting, storage or navigation. Keep browser protections in place when using
a browser. This research library is unsuitable as an HTML sanitizer or a
trust boundary.

## Evidence

- [Public API, JSON protocol and limits](docs/API.md)
- [Which algorithms came from Blink, with exact revisions](docs/UPSTREAM.md)
- [How to reproduce the Chromium comparisons](docs/TESTING.md)
- [Paired speed, memory and size results](bench/RESULTS.md) and
  [benchmark method](bench/README.md)

The application comparison checks identical answers on the same static
pages. The speed-oriented executable is 777,040 bytes and the compact
profile is 547,808 bytes. These figures exclude libraries and resources.
The smaller profile trades some speed for less space.

A separate experiment runs Blink's original C++ character-reference decoder
in a small adapter. The Blood decoder was faster in the three measured
workloads, but the C++ executable was smaller (59,640 versus 193,080 bytes).
The two programs use different support libraries. Neither comparison
isolates the effect of the programming language.

The ordered DOM checks match the tested document and fragment projections.
Known gaps include ambiguous character references in Chrome's fast path and
three text examples using `::first-line` or `::first-letter`.
[Read the precise test boundaries](docs/TESTING.md#known-differences-kept-in-the-tests).

## License

New code is [BSD-3-Clause](LICENSE). Retain the
[Chromium license](licenses/Chromium.txt) and
[original Blink notices](licenses/Blink.txt) for the translated material.
This independent project is unaffiliated with Chromium and Blood.
