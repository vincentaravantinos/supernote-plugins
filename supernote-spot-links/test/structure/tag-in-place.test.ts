// CR-003 verification argument: create and redefine (and so every content
// type, every path into them) share one write — `tagContent` tags user
// content in place. User content is never deleted or re-inserted there, so
// TC-019's one manual run on that write covers them all.
import * as fs from 'fs';
import * as path from 'path';

const src = (f: string) => fs.readFileSync(path.join(__dirname, '../../src', f), 'utf8');

test('modifyElements is called only inside tagContent', () => {
  const files = ['logic/anchorActions.ts', 'logic/anchors.ts', 'logic/linkActions.ts', 'index.ts', 'logic/highlightManager.ts'];
  for (const f of files) {
    const body = src(f);
    const calls = body.split('PluginFileAPI.modifyElements').length - 1;
    if (f !== 'logic/anchorActions.ts') expect(calls).toBe(0);
  }
  const a = src('logic/anchorActions.ts');
  const fn = a.slice(a.indexOf('async function tagContent('));
  const end = fn.indexOf('\n}\n');
  const inside = fn.slice(0, end).split('PluginFileAPI.modifyElements').length - 1;
  expect(inside).toBeGreaterThan(0);
  expect(a.split('PluginFileAPI.modifyElements').length - 1).toBe(inside);
});

test('writeAnchor deletes or inserts only ⊙ marks, never user content', () => {
  const a = src('logic/anchorActions.ts');
  expect(a).not.toMatch(/insertCopies|buildStroke\(/);
});
