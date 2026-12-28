# Source record

This is an independent translation of selected Blink code to Blood.
The source is [Chromium 158.0.8127.88](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/).
Commit `0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e` is both the tag target and
the revision reported by the reference Chrome Headless Shell. Reference tests
check the product version and revision before comparing any output.

## Character references

- [html_entity_parser.cc](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/html/parser/html_entity_parser.cc)
  contributes numeric and named reference handling, C1 mappings, attribute
  ambiguity and invalid scalar replacement in `lib/entities.blood`.
- [html_entity_search.cc](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/html/parser/html_entity_search.cc)
  contributes the narrowing prefix interval and most recent match. A cursor
  over a complete UTF-8 string replaces pushback in segmented UTF-16 input.
- [html_entity_names.csv](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/html/parser/html_entity_names.csv)
  supplies 2,231 name-to-codepoint mappings. `tools/entities.py` sorts and
  packs the factual table into read-only arrays, including a final offset.
  Regenerate with `python3 tools/entities.py path/to/html_entity_names.csv`.
  Pass `--check` to compare without writing. The generator verifies the
  SHA-256 of the source file first.

## Toolchain

[Blood v0.0.23](https://github.com/anomalyco/blood/tree/f3fc22cb0beab5bef698feaf274a7d472deb61af)
is a build prerequisite. The compiler identifies itself as 0.0.23 (#304e45c1).
The source release tag resolves to `f3fc22cb0beab5bef698feaf274a7d472deb61af`.
No compiler or prebuilt binary is included.

## Redistribution

Original work is under [BSD-3-Clause](../LICENSE). Keep the original
[Chromium](../licenses/Chromium.txt) and
[Blink notices](../licenses/Blink.txt) with the source, including the
conditions for each file. Reproduce the notices in documentation or other
materials supplied with binary distributions. For builds that include the
Blood runtime also consult the toolchain's LICENSE, THIRD-PARTY-NOTICES.md
and UNICODE-LICENSE.txt. No affiliation with the upstream projects is implied.

## Static HTML

- [html_tokenizer.cc](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/html/parser/html_tokenizer.cc)
  contributes tag open, end tags, name and attribute states, character data,
  escaped and double-escaped script scanning, appropriate end tags and
  comment termination. The port skips comment and doctype nodes.
- [html_tree_builder.cc](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/html/parser/html_tree_builder.cc)
  contributes implied elements, scope boundaries and insertion modes for
  common document, head, body, list, select and table structures. An element
  index and contiguous text replace Blink's live DOM and garbage collector.
- [html_document_parser_fastpath.cc](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/html/parser/html_document_parser_fastpath.cc)
  was investigated for a behavior difference only. A short fragment may
  decode an ambiguous attribute reference as text in Chromium. This port
  uses the normal attribute rule consistently. See the pinned counterexample
  in `tests/html.mjs`.

The optional comparison reads public input fields from
[html5lib-tests](https://github.com/html5lib/html5lib-tests/tree/9329e64694e7835d0dcff9811e22856ef6ad16f9/tree-construction).
It does not vendor that suite or execute its scripts. The expected results
come directly from the pinned Chromium, with scripting off.

## Foreign content

`lib/foreign.blood` uses the HTML integration points, MathML text integration
points, breakout check and element name adjustments from
`html_tree_builder.{cc,h}` and `html_element_stack.cc`. The two SVG JSON5
files provide spelling tables. `tools/svg_names.py` reproduces them, including
the additional names in Blink's case-adjustment code. MathML uses
`definitionURL`. This is HTML syntax with foreign islands, not XML parsing,
graphics rendering or an implementation of the SVG DOM.

## Repair and selection

The port follows the foster parenting, active formatting list, reconstruction,
adoption, scope and quirks-mode rules in html_tree_builder.cc,
html_construction_site.cc, html_stack_item.h, html_element_stack.cc and
html_formatting_element_list.cc. The normal case writes preorder indices
directly. Reparenting switches to a temporary child list, flattened on
completion. Nested template fragments are skipped using HTML and foreign
boundaries. The static single-select branch of
[html_selected_content_element.cc](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/html/forms/html_selected_content_element.cc)
supplies the ancestor checks and cloning behavior. There are no lifecycle
callbacks or live selection changes.

## CSS syntax

The port follows [css_tokenizer.cc](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/css/parser/css_tokenizer.cc)
and css_parser_idioms.cc/h. It implements character lookahead, names, escapes,
numeric tokens, strings, URLs, bad-token recovery, punctuation, hash types
and optional Unicode ranges. UTF-8 bytes replace the UTF-16 input stream.
Numeric spellings are kept verbatim, so clients can decide whether and how
to round. Comments are skipped. Block nesting flags, keyword IDs and EOF
are omitted. The test reader extracts literal calls from css_tokenizer_test.cc
at the same revision. As in Blink's tests, compare up to three tokens per
case plus the dedicated long stream. Inputs with unpaired UTF-16 surrogates
are outside the API.

## Responsive images

[html_srcset_parser.cc](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/html/parser/html_srcset_parser.cc)
and html_parser_idioms.cc supply the candidate scanner, parenthesis states,
descriptor validation, source density, object-fit geometry and selection.
This follows the no-Document branch. There is no network or cache preference.
The selector tracks two adjacent densities in one pass, keeping source order
on ties. The stable feature SrcsetSelectionMatchesImageSet uses the first
density at least as large as DPR or the highest available. The legacy switch
exercises the former geometric-mean rule. Numeric parsing uses Blood binary64
then binary32 rather than Chromium Decimal. Extreme values may round
differently. A zero slot width gives infinite density, encoded as JSON null.
The test reader extracts the default, legacy and two-dimensional cases in
html_srcset_parser_test.cc. Width -1 is accepted as an unused sentinel on
density-only input.

## Selector matching

The query compiler and matcher are original Blood code based on
[Selectors Level 4](https://www.w3.org/TR/selectors-4/) and
[CSS Syntax Level 3](https://www.w3.org/TR/css-syntax-3/#anb).
They use the ported tokenizer. Groups run in dependency order.
Each combinator propagates a set of element IDs in one traversal.
Relative selectors in :has() propagate backwards. The parser rejects
unsupported alternatives even in forgiving selector lists. The matching
stage excludes dynamic element state and pseudo-elements. The optional
style pass uses the same queries.

## Reproducing the source inputs

[chromium.sha256](chromium.sha256) lists the exact paths and byte digests of
the source, data and tests used by the port. Run
`python3 tools/upstream.py --fetch --corpus build/tree.tar.gz` from the
repository root to populate the ignored build directory. Remove `--fetch`
to recheck offline. The verifier checks the Chromium license, the original
block notices, both generated Blood tables, and the optional test archive.
The SHA-256 pins check byte identity, not author identity.

The C++ reference harness is test-only. `tools/native_reference.py` retains
the original license headers and complete Blink namespaces in
html_entity_parser.cc/h, html_entity_search.cc/h and html_entity_table.h.
It drops includes and header guards. The adapter supplies a byte cursor,
small vector, standard spans, UTF-16 to UTF-8 conversion and a table generated
from the same CSV. The two original C++ functions run without the Chromium
build system, allocator or renderer. Their behavior can be checked against
the separate real-browser tests. The C++ files and generated include files
are not compiled into any Blood output.

## Fragments and mixed content

The adjusted context and insertion-mode reset in html_tree_builder.cc
drive fragment parsing. A temporary stack boundary stands in for the
context element. Its children become top-level elements and text. This
supports script-inert HTML, SVG and MathML contexts without any ancestor
state from a live document. The optional DOM comparison uses detached
elements in a standards-mode document, matching its ordered text runs,
element namespaces and attributes. Contiguous text is coalesced even across
ignored comments. Template content is separate from document children.

## Token output

The standalone tokenizer shares tag, reference and raw text scanning with
the document parser. It also exposes comments and doctype identifiers,
including absent versus empty IDs and the force-quirks flag. Its initial
state is explicit. Without the tree builder it never changes to a raw mode
just because it saw a start tag. The html5lib-tests tokenizer comparison
checks emitted tokens for all six initial states in the public archive,
excluding XML-only tests, UTF-16 lone surrogates, source locations and
parse-error diagnostics. Expected tokens come from the pinned suite itself.

## Sizing and picture selection

The static branch of `sizes_attribute_parser.cc` and the value stack,
operator precedence and type checks from `sizes_math_function_parser.cc`
feed the candidate selector. `media_query_evaluator.cc` supplies feature
comparisons, orientation and width/height evaluation. `html_preload_scanner.cc`
supplies picture source ordering, media filtering, sizes and srcset handling.
There is no preload, fetch, decode, layout measurement or cache lookup. The
static format allowlist and media grammar are documented in [API.md](API.md).
The two-dimensional extension is opt-in. The default matches the runtime
feature declarations at this revision. Tests use literal sizes and math
vectors from the corresponding Blink test files and fresh local object URLs
for direct comparisons with `HTMLImageElement.currentSrc`.

## Author styles for reading

The static path of CSSParserImpl in `css/parser/css_parser_impl.cc` supplies
the rule, at-rule, prelude, block and declaration loops. The author-origin
port of `css/resolver/cascade_priority.h` and `cascade_map.cc/h` keeps the
winning declaration per property and reverses layer order for important
declarations. Source order is implicit in traversal. Specificity is computed
independently from Selectors Level 4, using the strongest matching branch of
a rule and the strongest possible branch of a functional pseudo-class.
The visibility projection, block separators and static treatment of closed
details are original reader policies. It does not import a browser's default
style sheet. See [API.md](API.md) for what it can resolve.

## Table rows and cell placement

The row order follows `html/html_table_rows_collection.cc`. Span parsing
uses `html/parser/html_parser_idioms.cc` and `html/table_constants.h`.
The row-group clipping and next available column rules follow
`layout/table/table_layout_utils.cc/h`, in particular ColspanCellTabulator.
The port stores an expiration row per occupied column, preserving spans
without expanding cells into a rectangular array. It handles HTML table
structure only. It does not infer a table from CSS or compute pixel sizes.

## Current browser parsing samples

[The WPT manifest](wpt.sha256) identifies the non-scripted `.dat` files
in Chromium at the same commit, in `html/syntax/parsing/resources`. Many
are also in the older html5lib-tests archive. The verifier fetches the data
separately. No WPT data files are redistributed. Only the HTML data and
context fields are used, and scripting-on cases are excluded. Both passes
compare against the running browser. Counts are separate to avoid counting
their overlapping examples as independent evidence.

## Form controls

`html/forms/option_list.cc/h` contributes the forward option traversal used
by selected content, option queries and control descriptions. The preorder
end index implements the skip-children operation. The immutable form owner,
radio groups, first legend exception, initial selectedness and selector
policies are independent implementations based on the [HTML form elements
standard](https://html.spec.whatwg.org/multipage/form-elements.html) and
[Selectors Level 4](https://www.w3.org/TR/selectors-4/). They are checked
against DOM properties and selector results on inert synthetic documents.
There is no event processing, validation, focus, editing or submission.

## Element queries and markup

`css/selector_query.cc/h` contributes the inclusive ancestor walk, original
target scoping, first and all match paths and the single-compound fast path.
The selector grammar and general mask evaluation remain independent code.
`editing/serializers/markup_formatter.cc/h` contributes the HTML text and
attribute masks, raw-text contexts and end-tag rules. Serialization iterates
the compact document, with its documented omissions. Browser tests compare
inner and outer HTML for every retained element of the serialization sample.

## Saved HTML files

`html/parser/html_meta_charset_parser.cc/h` contributes the head-state
prescan, unconditional first 1,024 bytes and raw-text exclusions. The charset
extraction and pragma rules come from `html/parser/html_parser_idioms.cc`.
The static scanner keeps one ASCII placeholder per high byte. BOM handling,
the small label list and decoders are independent code following the
[Encoding Standard](https://encoding.spec.whatwg.org/). There is no heuristic
encoding detector. Unsupported declared encodings fail explicitly.

## Text with line and cell separators

The port of [ElementInnerTextCollector](https://chromium.googlesource.com/chromium/src/+/0cefb18236a23db1ebb6b2bc040fbbaf8cbe759e/third_party/blink/renderer/core/editing/element_inner_text.cc)
covers the collapsed maximum of pending line breaks, explicit breaks,
paragraphs, cells, rows across sections, options, option groups and
non-rendered targets. The original implementation consults layout objects
and font-dependent text offsets. The Blood implementation walks text spans
in document order and carries a possible space across inline siblings.
The display rules for floats, positioned boxes and flex or grid children
follow [CSS Display 3 section 2.7](https://www.w3.org/TR/css-display-3/#transformations).
Whitespace and case handling use a subset of
[CSS Text 3](https://www.w3.org/TR/css-text-3/).
The two [pinned WPT resources](text.sha256) supply the getter examples and
style rules. Tests read string literals as data and do not execute external
test scripts. The WPT resources are fetched locally and excluded from Git.

## ID lookup

The optional index in `lib/id_index.blood` adapts first and ordered
duplicate matches from `dom/tree_ordered_map.cc/h`. Reverse insertion into
a list per nonempty ID preserves final tree order without invalidation or
mutation hooks. The ID fast path of `css/selector_query.cc` narrows a search
to the matching element or its subtree. The reader limits this optimization
to independent compounds and simple child or descendant relationships,
and keeps the general path for nested duplicate IDs and quirks mode.
