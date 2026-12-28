# Reproduce the comparisons

Start at the repository root on Linux x86-64. The native tests need only
the Blood toolchain and Clang. Use a disposable development environment.
All package code is local. No browser, npm package, network connection or
third-party test archive is needed for this first step.

```sh
blood --version
make check test
make all small demo
build/reader innertext < example/page.html
```

The demonstration writes three lines.

```text
Field notes
View map -> heron?tab=map&unit=km
large.webp
```

## Reference tools

The published run used Python 3.12.3, Node 26.14.0, GNU Make 4.3, Clang
23.1.8 and [Blood 0.0.23 for Linux x86-64](https://github.com/anomalyco/blood/releases/tag/v0.0.23).
Keep the Blood standard library store next to the executable. The release
archive `blood-0.0.23-linux-x86_64.tar.gz` has SHA-256
`22bc7b4896607dfc0d69dab91db54416b94367b81646e77d12054f682866ec9a`.
The compiler executable used here has SHA-256
`94a976eface5c6d2aa6e47ecc67791e0efbd041c6cc01b56c430428855e3d654`.

For browser comparisons use [Chrome for Testing, Headless Shell
158.0.8127.88 for Linux x64](https://storage.googleapis.com/chrome-for-testing-public/158.0.8127.88/linux64/chrome-headless-shell-linux64.zip).
Keep its adjacent resources and install the normal host libraries. The shell
executable used here has SHA-256
`ff725c1ed878243206416340acd981e9f60bb8265557f927967c782cfa480db4`.
The driver checks the live product version and revision
`0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e`. An incompatible build fails.

```sh
export CHROME=/path/to/chrome-headless-shell-linux64/chrome-headless-shell
make fixtures
make verify
make verify-small
```

`make fixtures` is the only step that downloads source and test inputs. It
checks digests before writing files into `build/`. It fetches the
[Chromium source list](chromium.sha256), [tree examples](wpt.sha256),
[text examples](text.sha256) and the [html5lib-tests
archive](https://github.com/html5lib/html5lib-tests/tree/9329e64694e7835d0dcff9811e22856ef6ad16f9).
The archive SHA-256 is
`37d2a0619856234e0631cfb08cf77f32420cba07ad4f3b3871ea991126cc5b57`.
The tests read regular files in the archive directly. They never install
or execute code from it. Existing files are verified again on every run.
A checksum mismatch stops the comparison.

Run as an ordinary account with a working browser sandbox. The reference
driver creates an empty profile, connects through an inherited pipe, puts
the page offline and removes the profile on exit. It leaves browser
protections enabled. Browser tests evaluate local comparison functions.
HTML from the tree-construction corpora goes into an inert document or a
detached fragment context. Tests requiring a rendered page use fixed
script-free examples, including reviewed text literals from the pinned
getter tests. Image and encoding comparisons use local object or data URLs.

## What the tests establish

The two reader profiles run the same suite. `tools/verify.sh` stops on
the first unexpected difference. It checks every case in each comparison,
including the documented exceptions below. The following describes the
checked scope, without adding overlapping suites together.

| Check | Coverage and comparison |
| --- | --- |
| Character references | 3,181 inputs per context against Chrome text and attribute decoding. Python independently enumerates all 2,231 named spellings. |
| HTML tokenizer | 7,028 expected token streams from html5lib-tests across six initial states. Four inputs with unpaired UTF-16 surrogates are outside the UTF-8 interface. |
| HTML document | 1,592 non-scripted full document inputs from html5lib-tests against Chrome element order, parents, names, attributes and text content. |
| Ordered DOM | 1,784 html5lib-tests inputs including 192 fragments. Separately, 1,945 inputs from Chromium's Web Platform Tests data including 206 fragments. All match the documented projection. The suites overlap. |
| Generated markup | 322 synthetic trees, 1,440 context combinations and 210 subtree serializations compared with the browser. |
| CSS syntax | 253 Blink tokenizer vectors and a long escaped stream. Ten lone-surrogate cases cannot be supplied as UTF-8. |
| Selectors | Document queries on four pages, invalid syntax, scoped queries, closest ancestors, matches and first results. Additional ID queries compare both indexed and ordinary trees with Chrome, including duplicate IDs and quirks mode. |
| Styles and text | Computed style flags and reading order on 178 generated pages at two widths. Separately, 252 body and element `innerText` reads per width and the public text getter inputs below. |
| Images and media | 98 candidate checks, 48 ordering and density checks, 157 sizes cases, 94 length expressions, and screen queries plus actual `currentSrc` at four viewport and density settings. |
| Forms and tables | Initial control descriptions and state selectors, table row order, spans and physical cell placement in synthetic six-column layouts. |
| Saved files | 20 fixed byte sequences compared with Chrome's selected encoding and decoded text, plus explicit failures and the UTF-8 fallback policy. |
| Agent output | Links, snapshots and normalized text on 26 pages against an independent implementation of the same policy using browser DOM APIs. |
| Protocol | Invalid requests, limits, framing, Unicode, recovery, failed replacement, clear and successive page loads. Session answers are compared with fresh parsing. |

### How to interpret a match

[The DOM comparison](../tests/projection.mjs) records ordered element and
text children, namespace URIs, local names and ordered attribute name/value
pairs. It coalesces neighboring text across omitted comments. The browser
performs document and fragment parsing. WPT and html5lib supply the inputs.
Each ordered suite omits eight scripting-on cases. Separate scripted test
directories, live template contents, comment nodes, doctypes, parse-error
positions and the complete HTML conformance suite are outside this result.
Only the tokenizer comparison checks comment and doctype tokens.

The [snapshot reference](../tests/reference.mjs) is a separate JavaScript
implementation of this project's reading policy. It does not evaluate
a browser accessibility tree. The [text comparison](../tests/inner_text.mjs)
instead calls the live `HTMLElement.innerText` getter.

### Known differences kept in the tests

- On the short input `<a href="x&notit;" aria-label="&#x41;">&notit;</a>`,
  this Chrome build returns `x¬it;` for the attribute. With a doctype it
  returns `x&notit;`. The port follows the normal attribute rule in both
  cases. [The counterexample](../tests/html.mjs) asserts both outcomes.
- The [public text comparison](../tests/inner_wpt.mjs) reads 273
  `testText` HTML literals from a pinned file. It omits 22 that depend on
  mutations, shadow trees, scripts, resource references or non-HTML targets.
  The three separate `testTextInSVG` calls are outside this extraction.
  Of 251 static comparisons with Chrome, 248 agree. Cases 75, 76 and 77
  apply uppercase through `::first-line` or `::first-letter`. The reader
  lacks that pseudo-element layout. The test checks the exact set of gaps
  and fails if it changes.

For further limits see [the API reference](API.md). For timed work see
[the benchmark method](../bench/README.md).

## Regression checks

The comparison suite was also exercised on a disposable copy of
[the tested source](https://github.com/nicolasmertens/blink-blood/tree/f70c938c49f86ba106f0a5b9d20eaf53eb347c31).
The original builds passed first. Each row changed one program line,
rebuilt the affected executable, checked the expected failure, then
restored that line. Test code was unchanged.

| Deliberate change | Source in the copy | What failed |
| --- | --- | --- |
| Change numeric reference 128 from U+20AC to U+20AD | `lib/entities.blood` line 9 | Chrome expected `€` and the port returned `₭`. The native comparison reported a different byte at offset 45 in the mixed input. |
| Require one line break around paragraphs instead of two | `lib/inner_text.blood` line 215 | The live text comparison caught `A\nB` where Chrome returned `A\n\nB`. |
| Ignore an exact display density and require a strictly higher one | `lib/srcset.blood` line 160 | The Blink image vectors caught selection of `2x.gif` when `1x.gif` should win. |
