import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

export const reader = process.env.READER || 'build/reader';

export function batch(requests) {
  const output = execFileSync(reader, ['batch'], {
    input: requests.map(q => JSON.stringify(q) + '\n').join(''),
    encoding:'utf8', timeout:90000, maxBuffer:128 * 1024 * 1024
  });
  const lines = output.split('\n');
  assert.equal(lines.pop(), '', 'missing newline');
  assert.equal(lines.length, requests.length, 'response count');
  return lines.map(line => JSON.parse(line));
}

export function compare(name, requests, expected) {
  assert.equal(expected.length, requests.length);
  assert.ok(expected.length > 0);
  const actual = batch(requests);
  for (const [i, response] of actual.entries()) {
    assert.deepStrictEqual(response, expected[i],
      name + ' #' + i + ': ' + JSON.stringify(requests[i]).slice(0, 400)
      + '\nBlood ' + JSON.stringify(response).slice(0, 500)
      + '\nreference ' + JSON.stringify(expected[i]).slice(0, 500));
  }
  console.log(name + ' matched ' + actual.length + ' requests');
}
