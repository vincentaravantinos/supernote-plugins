// B-007: `_data` exists only on the fake SDK's point accessors — on the
// tablet points are read through size()/getRange(). src/ must never use it.
import {readFileSync, readdirSync, statSync} from 'fs';
import {join} from 'path';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });
}

test('src/ reads stroke points only through the SDK accessor', () => {
  for (const f of files(join(__dirname, '../../src'))) {
    expect([f, /\._data\b/.test(readFileSync(f, 'utf8'))]).toEqual([f, false]);
  }
});
