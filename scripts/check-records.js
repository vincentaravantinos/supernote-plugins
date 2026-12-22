#!/usr/bin/env node
// Checks that the tracking files agree with each other and with the code:
// SPEC.md requirements <-> TEST_CASES.md <-> code, and BUGS/, CRS/ <-> BACKLOG.md.
// Usage: node scripts/check-records.js [repo root]
// Needs one app with its packages installed (npm ci), for the YAML reader.
//
// Exits 1 on any problem not listed in known-gaps.yaml, and on any entry of
// that list that no longer applies: a fixed gap can't silently come back.
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('node:child_process');
const YAML = require(yamlDir());

// The repo root has no packages of its own, so borrow an app's.
function yamlDir() {
  const repo = path.join(__dirname, '..');
  const dir = fs.readdirSync(repo).map(d => path.join(repo, d, 'node_modules', 'yaml')).find(d => fs.existsSync(d));
  if (!dir) {
    console.error('Run npm ci in one of the apps first.');
    process.exit(1);
  }
  return dir;
}

const OPEN = ['Pending', 'Parked', 'Logged', 'Analyzed', 'Escalated', 'Blocked'];
const CLOSED = ['Fixed', 'Done', 'Closed', 'Rejected', 'Not a bug', 'Not pursued', 'Not reproduced',
  'Superseded', 'Duplicate', 'Invalid', "Won't fix", 'Reverted'];
const TEST_FILE = /\.test\.[jt]sx?$/;

const read = (root, file) => fs.readFileSync(path.join(root, file), 'utf8');
const list = x => (x == null ? [] : Array.isArray(x) ? x : [x]);

// Tracked files plus new ones not committed yet; never node_modules.
function repoFiles(root) {
  const out = execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  return out.split('\0').filter(f => f && fs.existsSync(path.join(root, f)));
}

// A definition is a line starting with the id, in bold ("- **REQ-010**: …") or
// followed by a colon. "- REQ-031 (see above) also applies" is only a mention.
function definedReqs(spec) {
  return [...spec.matchAll(/^[-\s]*(?:\*\*(REQ-\d+)\*\*|(REQ-\d+):)/gm)].map(m => m[1] || m[2]);
}

// "REQ-360/400" cites both.
function citedReqs(text) {
  return new Set([...text.matchAll(/REQ-(\d+(?:\/\d{3})*)/g)].flatMap(m => m[1].split('/').map(n => `REQ-${n}`)));
}

// The three layouts in use: "status: X", "**Status**: X", and a "## Status" section.
function statusOf(text) {
  const m = text.match(/^[-*\s]*status\**:\**[ \t]*(.+)$/im) || text.match(/^## Status\s+(.+)$/m);
  if (!m) return null;
  const all = [...OPEN, ...CLOSED];
  const word = all.find(s => new RegExp(`^${s}\\b`, 'i').test(m[1].trim()));
  return { text: m[1].trim(), word, open: OPEN.includes(word) };
}

// Rows of BACKLOG.md's "Open…" and "Closed…" tables that name an issue file.
function backlogRows(text) {
  const rows = [];
  let open = null;
  let statusCol = -1;
  for (const line of text.split('\n')) {
    const heading = line.match(/^#+\s+(.*)/);
    if (heading) {
      open = /^open/i.test(heading[1]) ? true : /^closed/i.test(heading[1]) ? false : null;
      statusCol = -1;
    }
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').slice(1).map(c => c.trim());
    if (cells[0] === 'ID') statusCol = cells.indexOf('Status');
    const id = cells[0].match(/^\[?((?:B|CR|PCR)-\d+)\b/);
    if (!id || open === null) continue;
    const link = cells[0].match(/\((.*?)\)/);
    rows.push({ id: id[1], open, status: statusCol < 0 ? null : cells[statusCol], link: link && link[1] });
  }
  return rows;
}

function checkIssues(root, dir, files, report) {
  const at = f => (dir ? `${dir}/${f}` : f);
  const rows = files.includes(at('BACKLOG.md')) ? backlogRows(read(root, at('BACKLOG.md'))) : [];
  const issues = new Map();
  for (const f of files) {
    const m = f.startsWith(at('')) && f.slice(at('').length).match(/^(?:BUGS|CRS)\/((?:B|CR|PCR)-\d+)\.md$/);
    if (m) issues.set(m[1], f);
  }
  for (const [id, file] of issues) {
    const status = statusOf(read(root, file));
    if (!status || !status.word) {
      report('bad-status', id, status ? `status "${status.text}" is not one of: ${[...OPEN, ...CLOSED].join(', ')}` : 'the file has no status');
      continue;
    }
    const mine = rows.filter(r => r.id === id);
    if (mine.length === 0) report('no-backlog-row', id, `${status.word}, but not in BACKLOG.md`);
    if (mine.length > 1) report('several-backlog-rows', id, `${mine.length} rows in BACKLOG.md`);
    for (const row of mine) {
      if (row.open !== status.open) {
        report('backlog-mismatch', id, `the file says ${status.word}, BACKLOG.md lists it as ${row.open ? 'open' : 'closed'}`);
      } else if (status.open && row.status && !row.status.toLowerCase().startsWith(status.word.toLowerCase())) {
        report('backlog-mismatch', id, `the file says ${status.word}, BACKLOG.md says ${row.status}`);
      }
      if (row.link && at(row.link) !== file) report('backlog-mismatch', id, `the row links to ${row.link}`);
    }
  }
  for (const id of new Set(rows.map(r => r.id))) {
    if (!issues.has(id)) report('no-issue-file', id, 'in BACKLOG.md, but has no file');
  }
  return issues;
}

function parseCases(text, report) {
  const cases = [];
  for (const [, body] of text.matchAll(/^```yaml\n([\s\S]*?)\n```$/gm)) {
    const id = (body.match(/^id:\s*(\S+)/m) || [])[1] || 'an entry without id';
    let data;
    try {
      data = YAML.parse(body);
    } catch (e) {
      report('invalid-test-case', id, `not valid YAML: ${e.message.split('\n')[0]}`);
      data = { id, broken: true, traces_to: body.match(/^traces_to:.*(?:\n\s*-.*)*/m)?.[0].match(/(?:REQ|B)-\d+/g) };
    }
    cases.push(data);
  }
  const fences = (text.match(/^```yaml/gm) || []).length;
  if (fences !== cases.length) report('invalid-test-case', 'TEST_CASES.md', `${fences} yaml blocks opened, ${cases.length} readable`);
  return cases;
}

function checkCase(tc, ids, testFiles, testText, report) {
  const bad = detail => report('invalid-test-case', String(tc.id), detail);
  if (!/^TC-\d+$/.test(tc.id)) bad('its id is not TC-NNN');
  if (tc.broken) return;
  if (!tc.title) bad('no title');
  if (tc.outline) return bad('still an outline: give it steps or a verification');
  if (tc.verification) {
    const methods = list(tc.verification.methods);
    if (methods.length === 0) bad('verification without methods');
    if (!tc.verification.argument) bad('verification without an argument');
    for (const m of methods) {
      for (const id of list(m.manual)) if (!ids.manual.has(id)) bad(`names manual case ${id}, which doesn't exist`);
      for (const ref of list(m.automated)) {
        // "file — description" is checked by file, a bare entry by test name.
        const file = String(ref).match(/^\S+\.test\.[jt]sx?/);
        const exists = file ? testFiles.some(f => `/${f}`.endsWith(`/${file[0]}`)) : testText.includes(ref);
        if (!exists) bad(`names the automated test "${file ? file[0] : ref}", which doesn't exist`);
      }
    }
    return;
  }
  if (tc.expected) return bad('old format: one `expected` for the whole case instead of an `expect` per step');
  if (!Array.isArray(tc.needs)) bad('no `needs` list (`needs: []` if it needs nothing)');
  const steps = list(tc.steps);
  if (steps.length === 0) return bad('no steps');
  steps.forEach((s, i) => {
    if (typeof s !== 'string' && !(s && typeof s.do === 'string')) bad(`step ${i + 1} is neither text nor do/expect`);
  });
  if (!steps.some(s => s && list(s.expect).length > 0)) bad('no step has an `expect`');
}

function checkApp(root, app, files, report) {
  const mine = files.filter(f => f.startsWith(`${app}/`)).map(f => f.slice(app.length + 1));
  const issues = checkIssues(root, app, files, report);

  const defs = definedReqs(read(root, `${app}/SPEC.md`));
  const reqs = new Set(defs);
  for (const id of new Set(defs.filter((d, i) => defs.indexOf(d) !== i))) report('duplicate-requirement', id, 'defined more than once in SPEC.md');

  // Code only: BUGS/, CRS/ and DECISIONS.md are history and may name removed requirements.
  // A `traces_to:` in code is a sample test case in the runner's tests, not a citation.
  for (const f of mine.filter(x => /\.([jt]sx?|kt)$/.test(x))) {
    for (const id of citedReqs(read(root, `${app}/${f}`).replace(/^traces_to:.*$/gm, ''))) {
      if (!reqs.has(id)) report('unknown-requirement', `${id} in ${f}`, 'cited, but not in SPEC.md');
    }
  }

  const testFiles = mine.filter(f => TEST_FILE.test(f));
  if (testFiles.length === 0) report('no-automated-tests', 'npm test', 'the app has none');

  if (!mine.includes('TEST_CASES.md')) {
    if (reqs.size > 0) report('no-test-cases', 'TEST_CASES.md', `missing, so none of the ${reqs.size} requirements has a test case`);
    return;
  }
  const cases = parseCases(read(root, `${app}/TEST_CASES.md`), report);
  const all = cases.map(c => c.id);
  for (const id of new Set(all.filter((d, i) => all.indexOf(d) !== i))) report('invalid-test-case', id, 'its id is used twice');
  // Unescaped, so a test name matches however its quotes are written.
  const testText = testFiles.map(f => read(root, `${app}/${f}`)).join('\n').replace(/\\(['"`])/g, '$1');
  const ids = { manual: new Set(cases.filter(c => !c.verification && !c.outline).map(c => c.id)) };
  const traced = new Set();
  for (const tc of cases) {
    checkCase(tc, ids, testFiles, testText, report);
    const targets = list(tc.traces_to);
    if (targets.length === 0) report('unknown-trace', String(tc.id), 'traces to nothing');
    for (const t of targets) {
      const id = (String(t).match(/^(?:REQ|B|CR)-\d+\b/) || [])[0];
      if (id && id.startsWith('CR-')) report('unknown-trace', `${tc.id} to ${id}`, 'only a REQ or, with a reason, a B can be traced to');
      else if (!id || !(reqs.has(id) || issues.has(id))) report('unknown-trace', `${tc.id} to ${id || t}`, 'the target does not exist');
      else if (id.startsWith('B-') && !/no REQ/.test(t)) report('unknown-trace', `${tc.id} to ${id}`, 'traces to a bug without a "no REQ" reason');
      traced.add(id);
    }
  }
  for (const id of reqs) if (!traced.has(id)) report('untested-requirement', id, 'no test case traces to it');

  if (mine.includes('scripts/test-order.txt')) {
    for (const line of read(root, `${app}/scripts/test-order.txt`).split('\n').map(l => l.trim())) {
      if (line && !line.startsWith('#') && !ids.manual.has(line)) report('unknown-trace', `test-order.txt to ${line}`, 'no such manual case');
    }
  }
}

function findProblems(root) {
  const files = repoFiles(root);
  const problems = [];
  const reporter = where => (rule, id, detail) => problems.push({ where, rule, id, detail });
  checkIssues(root, '', files, reporter('process'));
  for (const spec of files.filter(f => /^[^/]+\/SPEC\.md$/.test(f))) {
    const app = spec.split('/')[0];
    checkApp(root, app, files, reporter(app));
  }
  return problems;
}

// known-gaps.yaml: {<app or process>: [{rule, ids, why}]}
function loadGaps(root) {
  const file = path.join(root, 'scripts', 'known-gaps.yaml');
  const data = fs.existsSync(file) ? YAML.parse(fs.readFileSync(file, 'utf8')) || {} : {};
  return Object.entries(data).flatMap(([where, entries]) => list(entries).flatMap(({ rule, ids, why }) => {
    if (!rule || !why || list(ids).length === 0) throw new Error(`known-gaps.yaml, ${where}: every entry needs rule, ids and why`);
    return list(ids).map(id => ({ where, rule, id, why }));
  }));
}

function check(root) {
  const key = x => `${x.where}|${x.rule}|${x.id}`;
  const problems = findProblems(root);
  const gaps = loadGaps(root);
  const known = new Set(gaps.map(key));
  const found = new Set(problems.map(key));
  return {
    fresh: problems.filter(p => !known.has(key(p))),
    known: gaps.filter(g => found.has(key(g))),
    gone: gaps.filter(g => !found.has(key(g))),
  };
}

function main() {
  const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
  const { fresh, known, gone } = check(root);
  const print = (title, items, line) => {
    if (items.length === 0) return;
    console.log(`\n${title}\n`);
    for (const i of items) console.log(`- ${i.where}: ${line(i)}`);
  };
  console.log('## Tracking files check');
  print(`❌ ${fresh.length} new problem(s):`, fresh, p => `${p.id}: ${p.detail} [${p.rule}]`);
  print(`❌ ${gone.length} known gap(s) no longer there. Delete them from scripts/known-gaps.yaml:`, gone, g => `${g.id} [${g.rule}]`);
  if (known.length > 0) {
    console.log(`\nKnown gaps, not blocking (${known.length}, from scripts/known-gaps.yaml):\n`);
    const groups = new Map();
    for (const g of known) {
      const title = `${g.where}, ${g.rule} (${g.why})`;
      groups.set(title, [...(groups.get(title) || []), g.id]);
    }
    for (const [title, ids] of groups) console.log(`- ${title}: ${ids.join(', ')}`);
  }
  const ok = fresh.length === 0 && gone.length === 0;
  if (ok) console.log('\n✅ No new problems.');
  process.exitCode = ok ? 0 : 1;
}

if (require.main === module) main();
module.exports = { check };
