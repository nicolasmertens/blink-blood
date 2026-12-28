#!/bin/sh
# Test locally in a clean checkout after "make fixtures" and "make".
# Reuses the same binary for every request. Network access is not required.
set -eu
: "${CHROME:?Set CHROME to Chrome Headless Shell 158.0.8127.88}"
: "${READER:=build/reader}"
export READER
test -x "$READER"
test -x "$CHROME"
core=build/upstream/third_party/blink/renderer/core
archive=build/tree.tar.gz
python3 tools/upstream.py --corpus "$archive" --wpt
node tests/protocol.mjs
node tests/session.mjs
node tests/ids.mjs
node tests/bytes.mjs
node tests/entities.mjs
node tests/tokens.mjs "$archive"
node tests/html.mjs
node tests/markup.mjs
node tests/corpus.mjs "$archive"
node tests/dom.mjs "$archive"
node tests/dom.mjs build/upstream --wpt
node tests/css.mjs "$core/css/parser/css_tokenizer_test.cc"
node tests/selectors.mjs
node tests/scoped.mjs
node tests/snapshot.mjs
node tests/controls.mjs
node tests/tables.mjs
node tests/images.mjs "$core/html/parser/html_srcset_parser_test.cc"
node tests/sizes.mjs "$core/css/parser"
node tests/styles.mjs
node tests/inner_text.mjs
node tests/inner_wpt.mjs
