#!/usr/bin/env python3
"""Regenerate the published comparison from two complete benchmark captures."""
import argparse
import json
from math import ceil, isfinite
from pathlib import Path
import re
from statistics import median


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(s):
    return isinstance(s, str) and re.fullmatch('[a-f0-9]{64}', s)


def check(application, native):
    m = application['meta']
    require((m['trials'], m['warmup'], m['runs']) == (7, 6, 25), 'expected a full application run')
    require((m['cpu'], m['node']) == (native['cpu'], native['node']), 'different CPU or Node versions')
    require([x['label'] for x in native['cases']] == ['prose', 'mixed', 'names'], 'native fixtures')
    require([(r['count'], r['op']) for r in application['cases']] ==
            [(n, op) for n in (8, 128, 1024) for op in ('links', 'snapshot', 'innertext', 'lookup')], 'application fixtures')
    for data, sides in [(application, ('blood', 'compact', 'chrome')), (native, ('cpp', 'blood'))]:
        for side in sides:
            binary = data['binaries'][side]
            require(binary['bytes'] > 0 and digest(binary['sha256']), 'invalid binary record')
            for case in data['cases']:
                require(len(case[side]) == 7, 'missing trial')
    for row in application['cases']:
        if row['op'] == 'lookup':
            loaded = row['data']['loaded']
            require(digest(loaded['sha256']) and loaded['elements'] == 7*row['count']+9, 'retained page')
            require(loaded['selectorBytes'] > 0, 'selector size')
        for name in ['answers', 'payload']:
            words = row['data'][name]
            require(len(words) == len(set(words)) == 8 and all(map(digest, words)), 'variant identity')
        for side in ['blood', 'compact', 'chrome']:
            for t in row[side]:
                require(t['firstUs'] > 0 and len(t['elapsedUs']) == 25, 'incomplete timing')
                require(all(us > 0 and isfinite(us) for us in t['elapsedUs']), 'invalid timing')
                require(len(t['samples']) == 4, 'incomplete sampling')
                for sample in t['samples']:
                    require(sample['processes'] >= (2 if side == 'chrome' else 1), 'process count')
                    require(sample['pssKiB'] > 0 and sample['privateKiB'] > 0, 'invalid memory reading')
    for row in native['cases']:
        require(row['passes'] == 128 and row['bytes'] >= 131072, 'native workload size')
        require(digest(row['sha256']) and digest(row['outputSha256']), 'native identity')
        for t in row['blood'] + row['cpp']:
            require(t['elapsedUs'] > 0 and t['maxRssKiB'] > 0, 'invalid native measurement')


def p95(xs):
    return sorted(xs)[ceil(0.95 * len(xs)) - 1]


def line(*values):
    print('| ' + ' | '.join(str(x) for x in values) + ' |')


def table(*names):
    print()
    line(*names)
    line(*['---' if i == 0 else '---:' for i in range(len(names))])


def summary(trials):
    def measure(f):
        return median(f(t) for t in trials)
    return {
        'first': measure(lambda t: t['firstUs']) / 1000,
        'warm': measure(lambda t: median(t['elapsedUs'])) / 1000,
        'p95': measure(lambda t: p95(t['elapsedUs'])) / 1000,
        'first_pss': measure(lambda t: t['samples'][0]['pssKiB']) / 1024,
        'final_pss': measure(lambda t: t['samples'][-1]['pssKiB']) / 1024,
        'private': measure(lambda t: t['samples'][-1]['privateKiB']) / 1024,
    }


def report(application, native):
    check(application, native)
    m = application['meta']
    print('# Measurements')
    print()
    print('These results describe a single machine and generated HTML. The reader')
    print('answers a limited set of static questions. Chromium can also execute')
    print('scripts, render pages and interact with them. Those jobs are outside the')
    print('experiment. Use the [method and commands](README.md) to reproduce it.')
    print()
    print(f"Recorded on {m['model']}, {m['platform']} {m['arch']} {m['kernel']},")
    print(f"one logical CPU, Node {m['node']}, Chrome Headless Shell {m['chrome']}.")
    print('All timings are milliseconds. Memory is in MiB (1,048,576 bytes).')
    print('Every paired trial checked the input and the complete returned answer.')
    print()
    print('## Static page tasks')
    print()
    print('Each column shows the median across seven fresh workers. Warm times are')
    print('medians of per-worker medians, after the first request and six warmups.')
    print('Memory is the final sampled proportional share of resident memory (PSS)')
    print('for the whole worker process tree. It excludes the common Node client.')
    sides = [('blood', 'Blood'), ('compact', 'Small'), ('chrome', 'Chrome')]
    table('Task', 'HTML bytes', 'JSON bytes', 'Blood ms', 'Small ms', 'Chrome ms',
          'Blood MiB', 'Small MiB', 'Chrome MiB')
    details = []
    for row in application['cases']:
        title = f"{row['op']} {row['count']:,}"
        values = [summary(row[key]) for key, _ in sides]
        line(title, f"{row['data']['htmlBytes']:,}", f"{row['data']['answerBytes']:,}",
             *(f"{v['warm']:.3f}" for v in values), *(f"{v['final_pss']:.2f}" for v in values))
        details.append((title, values))
    print()
    print('The number after the task is the article count. Each article adds a')
    print('heading, text, link and hidden span. The page also has a footer link.')
    print('Blood and Small are the same source built for speed and size respectively.')
    print('The first three tasks reparse the HTML on each request. Lookup loads the')
    print('page once and then rotates eight selectors, returning one element ID per')
    print('request. Chrome uses its own querySelector and innerText implementations.')
    print()
    print('### Startup, tail latency and memory')
    print()
    print('First includes worker setup and the first complete answer, with normal')
    print('operating-system file caching. P95 is the median of seven per-worker')
    print('95th percentiles. Private memory is Private_Clean plus Private_Dirty.')
    print('Samples do not measure peak use. All per-request timings and all four')
    print('samples per worker are in [the application capture](data/browser.json).')
    table('Task and worker', 'First ms', 'Warm p95 ms', 'First PSS MiB', 'Final private MiB')
    for task, values in details:
        for (_, name), v in zip(sides, values):
            line(task + ' / ' + name, f"{v['first']:.3f}", f"{v['p95']:.3f}",
                 f"{v['first_pss']:.2f}", f"{v['private']:.2f}")
    print()
    print('## A single native kernel')
    print()
    print('The smaller experiment links the original Blink character-reference')
    print('decoder and prefix search to a C++ adapter. The Blood executable calls')
    print('the port directly. Both read the same input once and decode it 128')
    print('times, alternating text and attribute rules. Entries are medians of seven')
    print('runs. GNU time reports the peak resident set (RSS) of one process.')
    print('This memory metric is different from the application PSS above.')
    table('Pattern', 'Input bytes', 'Blood ms', 'C++ ms', 'Blood peak MiB', 'C++ peak MiB')
    for row in native['cases']:
        def stat(key, field):
            return median(t[field] for t in row[key])
        line(row['label'], f"{row['bytes']:,}",
             *(f"{stat(k, 'elapsedUs')/1000:.3f}" for k in ('blood', 'cpp')),
             *(f"{stat(k, 'maxRssKiB')/1024:.2f}" for k in ('blood', 'cpp')))
    print()
    print('See the [native capture](data/native.json) for all measurements. The')
    print('C++ adapter and the Blood program use different support libraries.')
    print('The kernel comparison does not estimate full browser performance.')
    print()
    print('## Executable sizes')
    print()
    print('These are the files executed in the trials, without resources, shared')
    print('libraries, browser profiles, toolchains or the Node client. The two')
    print('decoder sizes illustrate why runtime features and linkage matter.')
    table('Program', 'Bytes', 'MiB')
    for data, names in [(application, sides), (native, [('blood', 'Blood decoder'), ('cpp', 'C++ decoder')])]:
        for key, name in names:
            size = data['binaries'][key]['bytes']
            line(name, f'{size:,}', f'{size / 1048576:.3f}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('browser', type=Path)
    parser.add_argument('native', type=Path)
    args = parser.parse_args()
    report(json.loads(args.browser.read_bytes()), json.loads(args.native.read_bytes()))
