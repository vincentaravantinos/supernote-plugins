// Tests check-records.js against small throwaway repos.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('node:child_process');
const { check } = require('./check-records');

const CASE = `\`\`\`yaml
id: TC-001
title: A thing
traces_to: [REQ-010]
needs: []
steps:
  - do: Tap.
    expect: It opens.
\`\`\`
`;
const BACKLOG = `## Open

| ID | Type | Status | Summary |
|----|------|--------|---------|
| [B-001](BUGS/B-001.md) | Bug | Pending | Broken |

## Closed

| ID | Type | Status | Summary |
|----|------|--------|---------|
| [CR-001](CRS/CR-001.md) | CR | Done | Added |
`;
const GOOD = {
  'app/SPEC.md': '- **REQ-010**: It opens.\n- REQ-010 (see above) also applies here: still.\n',
  'app/TEST_CASES.md': CASE,
  'app/BACKLOG.md': BACKLOG,
  'app/BUGS/B-001.md': '# B-001\n\n## Status\n\nPending\n',
  'app/CRS/CR-001.md': '---\nid: CR-001\nstatus: Done\n---\n',
  'app/src/a.ts': '// REQ-010\n',
  'app/test/a.test.ts': "test('opens it', () => {});\n",
};

// The good repo with some files changed (null = absent), as a list of problems.
function run(t, changes = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'records-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q', root]);
  for (const [file, text] of Object.entries({ ...GOOD, ...changes })) {
    if (text === null) continue;
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  const result = check(root);
  return { root, ...result, problems: result.fresh.map(p => `${p.where} ${p.rule} ${p.id}`) };
}
const app = (file, from, to) => {
  assert.ok(GOOD[`app/${file}`].includes(from));
  return { [`app/${file}`]: GOOD[`app/${file}`].replace(from, to) };
};

test('a consistent repo has no problems', t => {
  assert.deepEqual(run(t).problems, []);
});

const cases = {
  'a requirement without a test case':
    [app('SPEC.md', '- REQ-010', '- **REQ-020** (hard): More.\n- REQ-010'), 'untested-requirement REQ-020'],
  'a requirement defined twice':
    [app('SPEC.md', '- REQ-010 (see', '- **REQ-010**: Again.\n- REQ-010 (see'), 'duplicate-requirement REQ-010'],
  'code citing a missing requirement, also in the short form':
    [app('src/a.ts', 'REQ-010', 'REQ-010/020'), 'unknown-requirement REQ-020 in src/a.ts'],
  'a test case tracing to a missing requirement':
    [app('TEST_CASES.md', '[REQ-010]', '[REQ-010, REQ-030]'), 'unknown-trace TC-001 to REQ-030'],
  'a test case tracing to a bug without a reason':
    [app('TEST_CASES.md', '[REQ-010]', '[REQ-010, B-001]'), 'unknown-trace TC-001 to B-001'],
  'invalid YAML': [app('TEST_CASES.md', 'title: A thing', 'title: "A" thing'), 'invalid-test-case TC-001'],
  'a case without needs': [app('TEST_CASES.md', 'needs: []\n', ''), 'invalid-test-case TC-001'],
  'a case that checks nothing': [app('TEST_CASES.md', '    expect: It opens.\n', ''), 'invalid-test-case TC-001'],
  'a case id used twice': [{ 'app/TEST_CASES.md': CASE + CASE }, 'invalid-test-case TC-001'],
  'an unclosed test case block':
    [{ 'app/TEST_CASES.md': `${CASE}\n\`\`\`yaml\nid: TC-002\n` }, 'invalid-test-case TEST_CASES.md'],
  'an outline left behind':
    [{ 'app/TEST_CASES.md': '```yaml\nid: TC-001\ntitle: A\ntraces_to: [REQ-010]\noutline: later\n```\n' }, 'invalid-test-case TC-001'],
  'a verification naming a missing automated test':
    [{ 'app/TEST_CASES.md': '```yaml\nid: TC-001\ntitle: A\ntraces_to: [REQ-010]\nverification:\n  methods:\n    - {method: test, automated: ["opens it", "shuts it"]}\n  argument: Enough.\n```\n' }, 'invalid-test-case TC-001'],
  'a run order naming a missing case':
    [{ 'app/scripts/test-order.txt': '# order\n## One\nTC-001\nTC-009\n' }, 'unknown-trace test-order.txt to TC-009'],
  'an app without automated tests': [{ 'app/test/a.test.ts': null }, 'no-automated-tests npm test'],
  'a bug file without a row': [{ 'app/BUGS/B-002.md': '**Status**: Fixed\n' }, 'no-backlog-row B-002'],
  'a row without a file': [{ 'app/BUGS/B-001.md': null }, 'no-issue-file B-001'],
  'a fixed bug still listed as open': [app('BUGS/B-001.md', 'Pending', 'Fixed (PR 1)'), 'backlog-mismatch B-001'],
  'a parked bug listed as pending': [app('BUGS/B-001.md', 'Pending', 'Parked'), 'backlog-mismatch B-001'],
  'an unknown status': [app('BUGS/B-001.md', 'Pending', 'Maybe'), 'bad-status B-001'],
};
for (const [name, [changes, expected]] of Object.entries(cases)) {
  test(`reports ${name}`, t => assert.deepEqual(run(t, changes).problems, [`app ${expected}`]));
}

test('a sample test case inside a test file cites nothing, the rest of the file does', t => {
  const file = `const sample = \`\ntraces_to: [REQ-001]\n\`; // REQ-002\n`;
  assert.deepEqual(run(t, { 'app/test/b.test.ts': file }).problems, ['app unknown-requirement REQ-002 in test/b.test.ts']);
});

test('reports a process CR without a row', t => {
  assert.deepEqual(run(t, { 'CRS/PCR-001.md': 'status: Logged\n', 'BACKLOG.md': '## Open\n' }).problems, ['process no-backlog-row PCR-001']);
});

const GAP = 'app:\n  - {rule: no-backlog-row, ids: [B-002], why: old}\n';
test('a known gap does not block, a new one next to it does', t => {
  const r = run(t, { 'scripts/known-gaps.yaml': GAP, 'app/BUGS/B-002.md': 'status: Fixed\n', 'app/BUGS/B-003.md': 'status: Fixed\n' });
  assert.deepEqual(r.known.map(g => g.id), ['B-002']);
  assert.deepEqual(r.problems, ['app no-backlog-row B-003']);
});

test('a known gap that was fixed must leave the list, and needs a reason', t => {
  assert.deepEqual(run(t, { 'scripts/known-gaps.yaml': GAP }).gone.map(g => g.id), ['B-002']);
  assert.throws(() => run(t, { 'scripts/known-gaps.yaml': GAP.replace(', why: old', '') }), /needs rule, ids and why/);
});

test('the exit code says whether it may merge', t => {
  const exit = root => spawnSync('node', [path.join(__dirname, 'check-records.js'), root]).status;
  assert.equal(exit(run(t).root), 0);
  assert.equal(exit(run(t, { 'app/BUGS/B-001.md': null }).root), 1);
});
