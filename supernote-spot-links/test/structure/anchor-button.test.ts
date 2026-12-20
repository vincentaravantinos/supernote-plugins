// Verification argument (DECISIONS.md 2026-12-19): every lasso action goes
// through the one Anchor button, and the choice pop-up only lists what
// classify() returned. So classify's unit tests cover what each selection
// offers, and the pop-up itself is tested by hand once.
import {readFileSync} from 'fs';
import {join} from 'path';

const root = join(__dirname, '../..');
const src = (f: string) => readFileSync(join(root, f), 'utf8');

test('index.js registers exactly one button, on the lasso toolbar (REQ-010)', () => {
  const calls = src('index.js').match(/registerButton\(\s*(\d)/g) ?? [];
  expect(calls).toEqual(['registerButton(2']);
});

test('the choice pop-up is only ever opened with classify()\'s operations', () => {
  const s = src('src/index.ts');
  expect(s.match(/openChoice\(/g)).toHaveLength(1);
  expect(s).toContain('openChoice(c.ops)');
  expect(s).toContain('classify(selection, ');
});
