// B-102: the actions that replace the user's ink with tagged copies delete
// originals only after insertCopies has confirmed the copies are on the
// page. Its behaviour is tested on every path in test/actions/ink-safety.test.ts;
// this fails if a path inserts or deletes on its own again.
import * as fs from 'fs';
import * as path from 'path';

const root = path.join(__dirname, '../..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');

test.each([
  'src/logic/defineAction.ts',
  'src/logic/assignDefinitionAction.ts',
  'src/logic/renameAction.ts',
])('%s inserts copies only through insertCopies', f => {
  const src = read(f);
  expect(src).not.toMatch(/PluginFileAPI\.insertElements\(/);
  expect(src).toMatch(/insertCopies\(/);
});

test.each([
  'src/logic/defineAction.ts',
  'src/logic/assignDefinitionAction.ts',
  'src/logic/renameAction.ts',
])('%s: every delete comes after an insertCopies check in its function', f => {
  const src = read(f);
  // Split into top-level functions; each one that deletes must call
  // insertCopies before its first deleteElements.
  for (const fn of src.split(/\n(?=(?:export )?async function )/)) {
    const del = fn.indexOf('PluginFileAPI.deleteElements(');
    if (del < 0) continue;
    const check = fn.indexOf('insertCopies(');
    expect(check).toBeGreaterThanOrEqual(0);
    expect(check).toBeLessThan(del);
  }
});

// B-105: the lasso's numbers go stale at the save before the write; the
// originals are deleted only by numbers resolved after it.
test.each([
  'src/logic/defineAction.ts',
  'src/logic/assignDefinitionAction.ts',
  'src/logic/renameAction.ts',
])('%s resolves the lassoed ink after its save, before deleting it', f => {
  const src = read(f);
  const save = src.indexOf('saveCurrentNote(');
  const resolve = src.indexOf('resolveLassoAfterSave(');
  expect(resolve).toBeGreaterThan(save);
  expect(src).not.toMatch(/(strokes|newElements|contentStrokes)\.map\([^)]*\.numInPage/);
});

// `_data` exists only on the fake tablet's point lists; the real SDK's are
// read through size()/getRange() (serializeStroke).
test('lassoAfterSave reads points only the way the real SDK supports', () => {
  expect(read('src/logic/lassoAfterSave.ts')).not.toMatch(/_data/);
});
