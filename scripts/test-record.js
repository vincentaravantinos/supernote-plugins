// What a recorded test result was obtained on (PCR-017). Shared by every
// app's scripts/run-tests.js, which stores it, and by release-check.js,
// which compares it with the release: one copy, so both compute the same.
//
// In TEST_CASES.md, next to `date` and `checks`:
//   last_result:
//     build: 0.1.0+main.87d3549   # version the tablet ran
//     code: 1f0c…                 # fingerprint of that commit's code
//     steps: 9ab2…                # fingerprint of the steps as executed
//     accepted: {date, code, steps, why}   # only by release-check --accept
'use strict';

const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const hash = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);

// Steps and checks, not `needs` or the title. Line wrapping doesn't count.
function stepsFingerprint(steps) {
  return hash(JSON.stringify(steps ?? null, (_, v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v)));
}

// Files that can't change what the built plugin does.
const NOT_CODE = /(^|\/)(BUGS|CRS|docs|test|__tests__|__mocks__|test-logs)\/|^scripts\/|\.md$/;

// Source as Babel prints it without comments or layout: a comment-only edit
// keeps the fingerprint, any other edit changes it.
function withoutComments(babel, file, source) {
  const plugins = /\.ts$/.test(file) ? ['typescript'] : /\.tsx$/.test(file) ? ['typescript', 'jsx'] : ['flow', 'jsx'];
  return babel.transformSync(source, {
    filename: file, babelrc: false, configFile: false, comments: false, compact: true, parserOpts: { plugins },
  }).code;
}

// Fingerprint of an app's code at a commit. Leaves out comments, the files
// above and the version number, which the release itself bumps.
function codeFingerprint(app, commit, root = ROOT) {
  const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
  const babel = require(require.resolve('@babel/core', { paths: [path.join(root, app)] }));
  const entries = git('ls-tree', '-r', '-z', commit, '--', `${app}/`).toString().split('\0').filter(Boolean);
  if (entries.length === 0) throw new Error(`no ${app} at ${commit}`);
  const parts = [];
  for (const entry of entries) {
    const [info, full] = entry.split('\t');
    const [mode, , blob] = info.split(' ');
    const file = full.slice(app.length + 1);
    if (NOT_CODE.test(file)) continue;
    let content = blob;
    if (file === 'PluginConfig.json') {
      const { versionName, versionCode, ...rest } = JSON.parse(git('cat-file', 'blob', blob).toString().replace(/^\uFEFF/, ''));
      content = hash(JSON.stringify(rest));
    } else if (/\.[jt]sx?$/.test(file)) {
      content = hash(withoutComments(babel, file, git('cat-file', 'blob', blob).toString()));
    }
    parts.push(`${mode} ${file} ${content}`);
  }
  return hash(parts.join('\n'));
}

// The version the plugin last reported when it started, from logcat text;
// null if it didn't start in there.
function loadedBuild(logcat, pluginKey) {
  const at = `[${pluginKey}] init build=`;
  const line = logcat.split('\n').filter(l => l.includes(at)).pop();
  return line ? line.slice(line.indexOf(at) + at.length).replace(/['\r]/g, '').trim() : null;
}

// What the runner adds to last_result. `code` is null when the build can't
// be tied to a commit: no stamp, uncommitted changes, unknown commit.
const codeOf = new Map(); // a run asks for the same build after every case
function buildRecord(app, build, steps, root = ROOT) {
  const commit = /\+[^+]*\.([0-9a-f]{7,40})$/.exec(build ?? '')?.[1];
  let code = null;
  if (commit) {
    const key = `${root}:${app}:${commit}`;
    if (!codeOf.has(key)) {
      try { codeOf.set(key, codeFingerprint(app, commit, root)); } catch { codeOf.set(key, null); /* unknown commit */ }
    }
    code = codeOf.get(key);
  }
  return { build: build ?? null, code, steps: stepsFingerprint(steps) };
}

const checksOf = steps => (steps ?? []).flatMap(s => (typeof s === 'string' || s.expect == null ? [] : [].concat(s.expect)));

// Why a manual case doesn't count as passed on this code; [] if it does.
function openReasons(data, code) {
  const r = data.last_result ?? {};
  const answered = r.checks ?? [];
  const total = checksOf(data.steps).length;
  if (total === 0) return ['has no check to pass'];
  if (answered.length === 0) return ['not run'];
  const reasons = [];
  if (answered.some(c => c.status === 'fail')) reasons.push('failed');
  if (answered.length !== total || answered.some(c => c.status !== 'pass' && c.status !== 'fail')) reasons.push('not all checks answered');
  if (!r.build) reasons.push('no build recorded');
  else if (!r.code) reasons.push(`run on ${r.build}, which has no known commit`);
  else if (r.code !== code) reasons.push(`run on other code (${r.build})`);
  if (r.build && r.steps !== stepsFingerprint(data.steps)) reasons.push('steps changed since');
  return reasons;
}

// An acceptance holds for one state of the code and steps only.
function isAccepted(data, code) {
  const a = data.last_result?.accepted;
  return Boolean(a && a.why && a.code === code && a.steps === stepsFingerprint(data.steps));
}

const BLOCK_RE = /```yaml\n([\s\S]*?)\n```/g;

function loadCases(app, root = ROOT) {
  const file = path.join(root, app, 'TEST_CASES.md');
  if (!fs.existsSync(file)) throw new Error(`${app} has no TEST_CASES.md: there are no recorded results to check.`);
  const YAML = require(require.resolve('yaml', { paths: [path.join(root, app)] }));
  return [...fs.readFileSync(file, 'utf8').matchAll(BLOCK_RE)].map(m => YAML.parse(m[1]));
}

// Stores an acceptance in the case's last_result.
function accept(app, id, acceptance, root = ROOT) {
  const file = path.join(root, app, 'TEST_CASES.md');
  const YAML = require(require.resolve('yaml', { paths: [path.join(root, app)] }));
  const text = fs.readFileSync(file, 'utf8').replace(BLOCK_RE, (block, yaml) => {
    const data = YAML.parse(yaml);
    if (data.id !== id) return block;
    data.last_result = { ...(data.last_result ?? { date: null, checks: null }), accepted: acceptance };
    return `\`\`\`yaml\n${YAML.stringify(data).trimEnd()}\n\`\`\``;
  });
  fs.writeFileSync(file, text);
}

module.exports = { ROOT, stepsFingerprint, codeFingerprint, loadedBuild, buildRecord, openReasons, isAccepted, loadCases, accept };
