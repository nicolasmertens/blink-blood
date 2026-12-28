# The library and the examples have no third-party package dependencies.
BLOOD ?= blood
STRIP ?= strip
CLANGXX ?= clang++
CPU ?= 0
LIB = workspace.blood $(wildcard lib/*.blood)
CLI = $(LIB) $(wildcard cli/*.blood)
CPPFLAGS_BENCH = -std=c++20 -O3 -march=x86-64-v3 -DNDEBUG -fno-exceptions \
	-fno-rtti -ffunction-sections -fdata-sections -Wl,--gc-sections -Ibuild/native

.PHONY: all small check test demo fixtures verify verify-small native benchmark report
all: build/reader

small: build/reader-small

build/reader: $(CLI)
	mkdir -p build
	$(BLOOD) build reader.main --release --opt=3 -o $@
	$(STRIP) --strip-all $@

build/reader-small: $(CLI)
	mkdir -p build
	$(BLOOD) build reader.main --release --opt=z -o $@
	$(STRIP) --strip-all $@

build/demo: $(LIB) $(wildcard example/*.blood)
	mkdir -p build
	$(BLOOD) build demo.main --release --opt=3 -o $@
	$(STRIP) --strip-all $@

demo: build/demo
	build/demo

check:
	$(BLOOD) check
	$(BLOOD) lint

test:
	$(BLOOD) test

fixtures:
	python3 tools/upstream.py --fetch --corpus build/tree.tar.gz --wpt

verify: check test all
	tools/verify.sh

verify-small: small
	READER=build/reader-small tools/verify.sh

build/entitybench: $(LIB) $(wildcard bench/*.blood)
	mkdir -p build
	$(BLOOD) build entitybench.main --release --opt=3 -o $@
	$(STRIP) --strip-all $@

build/adapter: bench/adapter.cc tools/native_reference.py tools/upstream.py docs/chromium.sha256
	python3 tools/native_reference.py
	$(CLANGXX) $(CPPFLAGS_BENCH) bench/adapter.cc -o $@
	$(STRIP) --strip-all $@

native: build/entitybench build/adapter
	taskset -c $(CPU) node bench/native.mjs >build/native.json

benchmark: all small
	taskset -c $(CPU) node bench/run.mjs

report:
	python3 bench/report.py build/browser.json build/native.json >build/RESULTS.md
