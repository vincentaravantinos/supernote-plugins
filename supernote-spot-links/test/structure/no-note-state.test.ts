// REQ-700/710 by construction (DECISIONS.md 2026-12-19): the plugin keeps
// nothing about a note outside the note — anchors and links are tags in its
// content — so a restart, a rename or a copy can't lose track of them.
import {readFileSync, readdirSync, statSync} from 'fs';
import {join} from 'path';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(f => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

test('no storage outside the note in src/', () => {
  for (const f of files(join(__dirname, '../../src'))) {
    const s = readFileSync(f, 'utf8');
    expect([f, /NativeModules|writeFile|FileUtils|AsyncStorage|getPluginDirPath/.test(s)]).toEqual([f, false]);
  }
});
