# Library and reader reference

Use the `blink` package directly for repeated work on a page. All library
functions operate on caller-supplied data. The package requests no services
and does not open files, sockets or browser processes. It consumes complete
UTF-8 strings. The CLI adds standard input, standard output and arguments.

## Reader protocol

`build/reader` with no arguments reads a single HTML document and returns
one snapshot as JSON. `build/reader OP` reads one raw input. A string result
is still a JSON string. `build/reader batch` takes one JSON object per line
and produces one JSON value per line in order. The last request can end
at EOF. Each request is independent, even when the process stays alive.

```json
{"op":"query","selector":"article:has(h2) > a[href]","input":"<article><h2>Area</h2><a href='map'>Trail</a></article>"}
```

```json
[{"id":6,"parent":4,"tag":"a","attributes":[{"name":"href","value":"map"}],"text":"Trail"}]
```

Every batch request needs `op` and `input`. Page operations support
`context` for fragment parsing. Query and serialization operations also
accept a numeric `id`. The default is zero.

| Operation | Input | JSON result |
| --- | --- | --- |
| `snapshot` | HTML | Metadata, normalized text and items |
| `styled` | HTML, viewport | Same shape after static style filtering |
| `styles` | HTML, viewport | Rule diagnostics and per-element flags |
| `text` | HTML | Basic snapshot's text string |
| `innertext` | HTML, viewport, optional `id` | Text with line and cell separators |
| `links` | HTML | Array of raw `href` and `text` for `a[href]` |
| `controls` | HTML | Initial input, button, select and textarea descriptions |
| `tables` | HTML | Captions, rows and positioned cells |
| `tree` | HTML | Array of `id`, `parent`, `tag`, `attributes`, `text` |
| `dom` | HTML | Ordered `children` and `elements` with namespaces |
| `query`, `ids` | HTML, `selector`, optional `id` | Rows like `tree`, or just element IDs |
| `byid` | HTML, literal ID in `selector` | First element with that exact ID or zero |
| `first` | HTML, `selector`, optional `id` | First matching descendant or zero |
| `matches`, `closest` | HTML, `id`, `selector` | Boolean or inclusive nearest ancestor ID, zero if absent |
| `outer`, `inner` | HTML, optional `id` | HTML string of the retained element or its children |
| `images` | HTML, viewport | One selected source per HTML `img` |
| `tokens` | HTML, optional `state` and `last` | HTML tokens |
| `decode`, `attribute` | Text | Decoded HTML references in text or attribute context |
| `css` | CSS, optional `ranges` | CSS tokens |
| `media` | Media query list, viewport | Boolean |
| `length` | CSS length expression, viewport | CSS pixels or `null` |
| `sizes` | HTML sizes attribute, viewport | Source size |
| `srcset` | Candidate list and slot parameters | Best image candidate |

In single-request mode use `reader byid KEY`, `reader query [ID] SELECTOR`, `reader ids [ID]
SELECTOR`, `reader first [ID] SELECTOR`, `reader matches ID SELECTOR`,
`reader closest ID SELECTOR` or `reader inner|outer|innertext [ID]`. Quote the
selector in a shell. Use batch mode to specify other optional fields.

## Reuse one document

`reader session` accepts the same line framing as `batch`. A `load` request
requires `input` and accepts optional `context`. It returns an object with
the `elements` count. Each later page operation omits `input` and `context`.
Use `clear` to discard the document or `load` to replace it. Each successful
load starts a new set of IDs. There is no global cache or cross-process state.

```jsonl
{"op":"load","input":"<h1>Atlas</h1><p id='bay'>North</p>"}
{"op":"first","selector":"#bay"}
{"op":"innertext","id":5}
{"op":"clear"}
```

Those answers are `{"elements":5}`, `5`, `"North"` and `{"cleared":true}`.
An empty session returns `{"error":"empty"}` for a page query. A failed
load or malformed JSON clears the session. A selector error leaves it intact.
Use batch mode for independent text, token, sizing and CSS operations.
Session mode reuses the parsed tree. It recomputes styles and selector
matches on demand. A session adds the optional ID index at load time.
Process exit releases the retained document.

## Document model

```blood
let doc = blink.parse(html)?
let fragment = blink.parse_fragment("<td>Red<td>Blue", "tr")?
let plan = blink.compile_selector("tr > td:first-child")?
let id = blink.query_first(doc, 0, plan)
if id != 0 {
    let text = blink.text_content(doc, id)
    let cell = blink.outer_html(doc, id)?
}
```

- `parse(input)` returns a `Document`. `parse_fragment(input, context)`
  returns the children of an HTML context like `table`, `tr`, `textarea` or
  `template`. Use `svg svg`, `svg foreignObject` or `math mtext` for a
  namespaced context. No live ancestors are supplied. Fragment context keys
  are limited to ASCII element names.
- IDs run from 1 through `count(doc)` in repaired document order. Zero is
  the document or fragment container for child traversal and whole-document
  queries, and means absent for an element result. The context element itself
  is absent from fragments. An ID is meaningful only in the same document.
- `parent`, `previous`, `next_sibling`, `first_child` and `last_child` take
  `(doc, id)` and refer to elements. All descendant IDs lie strictly between
  `id` and `subtree_end(doc, id)`. `children(doc, id)` instead returns direct
  mixed content. Each `Child` has either a nonzero `id` or a text string
  with `id` zero. Adjacent text is coalesced, including across omitted comments.
- `tag_name`, `namespace_uri` and `text_content` take `(doc, id)`.
  `attributes(doc, id)` returns ordered name/value pairs.
  `attr(doc, id, key)` returns an optional borrowed value. Attribute lookup
  folds ASCII case. Borrowed strings live as long as the document. Use
  `.to_owned()` to keep one independently. Absent IDs yield empty views or
  zero. The library stores qualified attribute spellings, without a separate
  namespace for each attribute.
- `quirks_mode`, `is_fragment`, `has_scripts` and `has_foreign_content` take
  the document. Quirks mode affects parsing and ID/class matching.
- `outer_html(doc, id)` and `inner_html(doc, id)` serialize only retained
  nodes. Use zero for all retained markup. Attribute quoting and escapes
  follow HTML syntax. Raw script and style contents stay raw. Doctypes,
  processing instructions, comments, shadow roots and nested template contents
  are absent from this tree. Serialization cannot recover the input bytes.

## Element IDs and repeated lookups

`element_by_id(doc, key)` follows `getElementById` and returns the first
exact, nonempty ID in document order or zero. The literal key can include
spaces and punctuation. This lookup remains case sensitive in quirks mode.
For repeated queries use `index_ids(mut doc)` after parsing. The index is
optional and calling this twice on the same document is harmless. It speeds
up simple ID, exact ID attribute and ID-anchored child or descendant queries.
Other selectors, quirks mode and ambiguous nested matches use the general
engine. An indexed page can require extra memory in proportion to its IDs.

## Selectors

`query(doc, string)?` compiles and runs a selector. Use
`compile_selector(string)?` once and pass the result to `query_with(doc, plan)`
when matching the same selector many times. `query_from(doc, root, plan)` and
`query_first(doc, root, plan)` restrict results to descendants. Ancestors
outside that subtree may still participate. `matches(doc, id, plan)` and
`closest(doc, id, plan)` use the target as `:scope`. Document scope is the
document element. A fragment container has no element to match as `:scope`.

Supported syntax includes selector lists, type and universal selectors,
IDs, classes, presence and the six attribute operators, the `i` flag,
escapes, descendant, child and both sibling combinators. The following pseudo-classes are available.

- `:root`, `:scope`, `:empty`, `:link`, `:any-link`
- First, last, only, nth and nth-last for child and of-type, including
  `:nth-child(An+B of selector-list)` and its reverse
- `:not()`, `:is()`, `:where()` and relative `:has()`
- `:enabled`, `:disabled`, `:checked`, `:required`, `:optional`, `:default`
  and `:indeterminate` for supported initial HTML states

Unsupported syntax raises `SelectorError { kind, token }`. The token index
is zero-based, excluding comments. The parser is strict inside forgiving
lists. Nested `:has()`, explicit selector namespaces, pseudo-elements, the
`s` attribute flag, dynamic focus, hover and visited state are unsupported.

## Agent projections

`links(doc)?` uses raw text content, including whitespace and hidden
descendants. `snapshot(doc)?` and `reading_text(doc)?` use a different reading
policy. They skip the head, script, style, template, iframe, noembed, noframes,
title, datalist, hidden elements, `aria-hidden=true` and hidden inputs.
Image alt text is included. Block boundaries and line breaks separate words.
`normalize_space(s)` collapses only HTML whitespace. Nonbreaking spaces remain.

A `Snapshot` carries `title`, `lang`, `base`, `canonical`, `description`,
`text`, `items`, and the feature hints `scripts`, `styles`, `frames` and
`foreign`. Items carry `id`, `tag`, `role`, `name` and `url`. Names use
visible ID references, ARIA labels, explicit or wrapping labels, alt text,
content, title and placeholder as applicable. Only the first explicit label
is used. Raw links, metadata and item URLs are never resolved or visited.
A hint can be false even if a page relies on behavior the reader cannot see.

`controls(doc)?` describes initial controls in document order, excluding
`input type=hidden`. Each result contains `id`, `owner` (form ID or zero),
`kind`, `name`, `label`, `disabled`, `required`, `checked` and `options`.
Each option has `id`, `label`, `selected` and `disabled`. No form submission
or input value field is generated. This is a structure view, without CSS
filtering. Content and attributes may contain arbitrary text. Malformed form
associations, live user edits, custom elements and validation are outside its scope.

`tables(doc)?` lists HTML tables in document order. Each has `id`, `caption`,
`columns` and `rows`. Rows follow HTML row collection order, with head rows
first and foot rows last. A row has `id`, `section` and `cells`. A cell has
`id`, zero-based `column`, effective `col_span` and `row_span`, `header`,
raw `scope` and `headers`, and normalized `text`. A zero row span reaches
the end of its section. Nested tables get their own entries. Parent cells
include descendant text. Coordinates are logical columns, without CSS layout.

## Reading with line and cell separators

`inner_text(doc, id, viewport)?` approximates `HTMLElement.innerText` for
the supplied element. ID zero picks the body. The command-line equivalent
is `reader innertext [ID]`. It keeps explicit line breaks, joins adjacent
paragraph breaks, separates table cells with tabs and rows with newlines,
and renders select options as separate lines. For example, two rows
containing a bay name and count produce `"Bay\tCount\nNorth\t4"`. It uses CSS
visibility and whitespace. Unlike the basic snapshot, it can include
`aria-hidden` text, omits image alt text and does not compute labels.

For detached fragments and targets suppressed by `display:none`, the result
is raw text content. A target locked by `content-visibility:hidden` returns
an empty string. Inline text can inherit whitespace effects from neighboring
nodes. The pass reads the whole document for context on each call.
Preformatted text, pre-line and common uppercase and lowercase conversions
are supported. The library uses simple Unicode case conversion with explicit
handling for sharp s and Turkish or Azerbaijani i. It cannot represent every
contextual mapping, language rule, anonymous table box, replaced element,
SVG text layout or descendant of a closed details element. There is no font
shaping, line fitting, first-line or first-letter pseudo-element support.

## Static author styles

`styled_snapshot(doc, viewport)?` calculates a limited author cascade.
`read_styles(doc, viewport)?` returns a `StyleReport`. Its `elements` array
is indexed by ID minus one. `display_none` applies to the element itself.
`suppressed` also includes ancestors with no display, hidden content and
the closed portion of details. `visibility_hidden` is inherited and a child
can restore visibility. `content_hidden` hides the contents. `block` is a
reading separator heuristic. The first summary of a closed details remains.

The supported inputs are inline declarations, embedded CSS, `style[media]`,
`@media`, one level of anonymous or named `@layer`, layer order statements,
selector specificity, source order and `!important`. Recognized properties
include `display`, `visibility`, `content-visibility`, `float`,
`position`, `white-space`, `text-transform` and the CSS-wide forms of `all`.
Float and position only affect the outer display used for text. The last two
text properties apply to `innertext`. Important declarations reverse layer
ordering. Basic values include
`none`, `contents`, common inline, block, table, flex and grid displays,
`hidden`, `visible`, `collapse` and `auto` where applicable. `initial`,
`inherit`, `unset` and `revert` are supported for these properties.
Author display may override the ordinary HTML hidden default.

The report counts supported `rules` with relevant declarations, `skipped`
rules, `unresolved` declarations and `external` references. These are hints,
not a completeness check. Unsupported rules are skipped, unknown declarations
are normally ignored, and no external stylesheet is loaded. There is no
custom property substitution, full default stylesheet, geometric visibility,
font measurement, opacity processing, animation, generated content, shadow
cascade, CSS nesting or pixel rendering.

## CSS and responsive images

`Viewport` uses `width` 1024, `height` 768, `em` 16 and `dpr` 1 by default.
Dimensions are nonnegative CSS pixels. Font size and pixel density must be
positive. `dark` and `two_dimensional` default to false. Set these fields
at the top level of a JSON request.

- `css_tokens(input, ranges)?` emits `kind`, `value`, `unit`, `range_start`
  and `range_end`. Punctuation names itself. Numeric spellings are preserved.
  Enable `ranges` only for Unicode-range descriptors. Comments and EOF are
  omitted.
- `css_length(input, viewport)?` returns an optional single-precision length.
  Supports zero, px, in, cm, mm, q, pt, pc, em, rem, ex, ch, vw, vh, vi, vb,
  vmin, vmax and small, large and dynamic viewport prefixes. Uses horizontal
  writing, the same viewport for all sizes and half an em for ex and ch.
  Supports `calc`, `min`, `max` and `clamp`. A negative math result clamps
  to zero. A negative literal or percentage does not resolve.
- `media_matches(input, viewport)?` evaluates a screen query list. Includes
  screen, print, all, negation, conjunction and disjunction, width, height,
  orientation, aspect ratio, resolution and preferred color scheme. Supports
  common min/max and numeric range forms. Unknown features cannot establish
  a match. It does not report actual device capabilities.
- `source_size(input, viewport)?` resolves the first matching `sizes` entry.
  It returns `width`, `height`, `fit`, `automatic` and `matched`. Without a
  measured layout box, `auto` uses the explicit fallback or 100vw. The
  experimental contain/cover pair syntax requires `two_dimensional=true`.
- `image_candidates(srcset, options)?` returns valid candidates in source
  order. `choose_image(src, srcset, options)?` returns one `ImageCandidate`.
  For the `srcset` operation, `input` is the candidate list. `src` is the
  fallback. `width` is the resolved slot width, `height` defaults to -1,
  `fit` to `fill`, `ratio` to zero, `dpr` to 1 and `legacy` to false.
  A width descriptor suppresses the fallback. The first density at least
  equal to the requested DPR wins, falling back to the highest available.
  Equal densities keep the earlier candidate. A missing result has an empty
  URL. A nonfinite density becomes JSON `null`.
- `images(doc, viewport)?` considers preceding `source` elements in a picture
  and the img fallback. Results have `id`, `source` (winning element ID),
  `alt`, `url`, `slot` and `density`. The fixed MIME list accepts WebP, AVIF,
  JPEG, PNG, SVG, GIF, APNG, BMP and ICO. No cache preference, decoding,
  network status, actual browser codecs or resource fetches participate.

## HTML tokens and character references

`html_tokens(input, state, last)?` takes `data`, `rcdata`, `rawtext`,
`script`, `plaintext` or `cdata`. The last start-tag name enables appropriate
end-tag recognition. Without a tree builder the caller chooses the initial
state. Tokens carry `kind`, `data`, `attributes`, `self_closing`, nullable
`public_id` and `system_id`, and `force_quirks`. Character runs are coalesced.
`decode(input, attribute)` decodes references only, preserving other bytes.

## Bounds and errors

A library `Limit { kind }` reports an unsupported parameter or exceeded
resource bound. The CLI emits an object with an `error` key. For example,
`{"error":"selector","kind":"pseudo","token":1}`. An invalid request or
unknown operation can be followed by another valid line in batch mode.
Single-request errors return nonzero. A framing, invalid UTF-8 or I/O error
can end the process. Do not retry an unchanged oversized input.

- One-shot stdin and each parsed page allow 8 MiB. A batch line allows
  16 MiB including escaped JSON. HTML token streams, CSS input and srcset
  each allow 1 MiB and at most 65,536 tokens or candidates per call.
- Document bounds include 262,144 elements, depth 512, 256 attributes per
  element and 524,288 stored attributes. Additional repair and text bounds
  apply. The CLI limits `dom` and row projections to 32,768 elements.
- Selectors allow 8,192 bytes, 512 tokens, 32 groups and 12 nested group
  levels. Styles limit group nesting and charge selector tokens multiplied
  by document size against a bounded work budget.
- Reading projections, labels, table text and serialized markup have
  separate 16 MiB content budgets. JSON escaping, record overhead and
  overlapping views can make wire size larger than input size. These checks
  do not impose a global memory or CPU ceiling. Use an isolated worker with
  external limits for experiments.

## Saved files with a byte encoding

`reader saved [CHARSET] < file.html` takes raw bytes and returns `encoding`,
`source` and `page` (a basic snapshot). This is a one-shot operation. All
other commands, including JSON lines, expect UTF-8. In Blood call
`decode_html(bytes, transport)?`, then `parse(decoded.text)?`. Use `""` when
there is no transport charset. The byte-order mark wins, followed by the
supplied transport label, the first declared meta encoding and a strict
UTF-8 fallback. `source` is `bom`, `transport`, `meta` or `fallback`.

The supported decoders are UTF-8, Windows-1252, UTF-16LE and UTF-16BE.
Common Latin-1 and ASCII labels map to Windows-1252. As in HTML, a meta
declaration for UTF-16 maps to UTF-8 and `x-user-defined` maps to Windows-1252.
The meta scan includes the first 1,024 bytes and can go farther inside the
head. Unlike a full browser, the reader rejects unknown declared encodings
and malformed UTF-8. Both input and decoded text are bounded to 8 MiB.
