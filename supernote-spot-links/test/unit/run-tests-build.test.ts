// CR-076: each recorded result says which build, code and steps it was
// obtained on. Runs the real runner in a throwaway repo, against a fake adb.
const {spawn, execFileSync} = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const APP = path.join(__dirname, '../..');
const env = {
  ...process.env,
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t',
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
};
// $T/tablet: a tablet is connected. $T/buffer: what its log already holds.
// $T/live: what it logs during the run. Killing $T/capture = unplugging it.
const ADB = `#!/usr/bin/env bash
case "$1 $2" in
  "get-state "*) [[ -f "$T/tablet" ]] && echo device || exit 1 ;;
  "logcat -c") : > "$T/buffer" ;;
  "logcat -d") cat "$T/buffer" ;;
  "logcat -v") echo $$ > "$T/capture"; [[ "$*" == *"-T 1"* ]] && n=0 || n=+1; exec tail -n "$n" -f "$T/live" ;;
  "wait-for-device "*) while [[ ! -f "$T/tablet" ]]; do sleep 0.05; done ;;
esac
exit 0
`;
const CASES = `# Test Cases

\`\`\`yaml
id: TC-001
title: One
traces_to: [REQ-001]
needs: []
steps:
  - do: Tap it.
    expect: It opens.
  - do: Tap it again.
    expect: It closes.
\`\`\`

\`\`\`yaml
id: TC-002
title: Two
traces_to: [REQ-001]
needs: []
steps:
  - do: Draw.
    expect: Ink shows.
\`\`\`
`;

let T: string;
let commits: string[];
const at = (...p: string[]) => path.join(T, ...p);
const git = (...args: string[]) => execFileSync('git', args, {cwd: at('repo'), env}).toString().trim();
const build = (i: number) => `1.0.0+main.${commits[i]}`;
const started = (version: string) => `12-22 10:00:00.000 I/ReactNativeJS( 1): '[Demo] init build=${version}'\r\n`;
const casesFile = () => at('repo/demo/TEST_CASES.md');
// Outside Jest, which can't load `yaml`, and with the root script's own code.
const inNode = (expr: string) => JSON.parse(execFileSync('node', ['-e',
  `const r = require('./scripts/test-record'); console.log(JSON.stringify(${expr}))`], {cwd: at('repo')}).toString());
const result = (id: string) => inNode(`r.loadCases('demo').find(c => c.id === '${id}').last_result ?? null`);
const open = (id: string, i: number) =>
  inNode(`r.openReasons(r.loadCases('demo').find(c => c.id === '${id}'), r.codeFingerprint('demo', '${commits[i]}'))`);

beforeEach(() => {
  T = fs.mkdtempSync(path.join(os.tmpdir(), 'run-tests-'));
  for (const d of ['bin', 'repo/scripts', 'repo/demo/scripts', 'repo/demo/src']) fs.mkdirSync(at(d), {recursive: true});
  fs.writeFileSync(at('bin/adb'), ADB, {mode: 0o755});
  for (const f of ['tablet', 'buffer', 'live']) fs.writeFileSync(at(f), '');
  fs.copyFileSync(path.join(APP, '../scripts/test-record.js'), at('repo/scripts/test-record.js'));
  for (const f of ['run-tests.js', 'test-cases-lib.js']) fs.copyFileSync(path.join(APP, 'scripts', f), at('repo/demo/scripts', f));
  fs.symlinkSync(path.join(APP, 'node_modules'), at('repo/demo/node_modules'));
  fs.writeFileSync(at('repo/.gitignore'), 'node_modules\ntest-logs\n');
  fs.writeFileSync(at('repo/demo/PluginConfig.json'), '\uFEFF{"name":"Demo plugin","versionName":"1.0.0","pluginKey":"Demo"}');
  fs.writeFileSync(casesFile(), CASES);
  git('init', '-q');
  commits = ['1', '2'].map(n => {
    fs.writeFileSync(at('repo/demo/src/a.ts'), `export const a: number = ${n};\n`);
    git('add', '-A');
    git('commit', '-qm', n);
    return git('rev-parse', '--short=7', 'HEAD');
  });
});
afterEach(() => fs.rmSync(T, {recursive: true, force: true}));

// Answers the runner's prompts in order; a function runs first and returns
// the answer. No answers left: closes the input. Resolves to the output.
type Answer = string | (() => string | Promise<string>);
function run(args: string[], answers: Answer[], extra: Record<string, string> = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const {TEST_BUILD: _, ...clean} = env as any;
    const child = spawn('node', ['scripts/run-tests.js', ...args],
      {cwd: at('repo/demo'), env: {...clean, ...extra, T, PATH: `${at('bin')}:${process.env.PATH}`}});
    let out = '';
    let asked = 0;
    let busy = Promise.resolve();
    const left = [...answers];
    child.stdout.on('data', (d: Buffer) => {
      out += d;
      const prompts = out.match(/Result\? |optional: |Which version|Press Enter to continue/g)?.length ?? 0;
      for (; asked < prompts; asked++) {
        busy = busy.then(async () => {
          const next = left.shift();
          if (next === undefined) child.stdin.end();
          else child.stdin.write(`${typeof next === 'string' ? next : await next()}\n`);
        });
      }
    });
    child.stderr.on('data', (d: Buffer) => { out += d; });
    child.on('error', reject);
    child.on('close', () => (left.length > 0 ? reject(new Error(`${left.length} answer(s) not asked for:\n${out}`)) : resolve(out)));
  });
}
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
// The tablet logs a plugin start during the run, then the tester answers.
const thenStarts = (version: string, answer: string) => async () => {
  fs.appendFileSync(at('live'), started(version));
  await pause(300);
  return answer;
};

jest.setTimeout(30000);

test('the build the plugin reported before the run is recorded, and the pass counts for its code only', async () => {
  fs.writeFileSync(at('buffer'), started(build(0)) + started(build(1)));
  await run(['--case', 'TC-001'], ['p', 'p']);
  const r = result('TC-001');
  expect(r).toMatchObject({build: build(1), checks: [{status: 'pass'}, {status: 'pass'}]});
  expect(open('TC-001', 1)).toEqual([]);
  expect(open('TC-001', 0)).toEqual([`run on other code (${build(1)})`]);
});

test('a plugin start during the case wins over the log before the run and over TEST_BUILD', async () => {
  fs.writeFileSync(at('buffer'), started(build(0)));
  await run(['--case', 'TC-002'], [thenStarts(build(1), 'p')], {TEST_BUILD: build(0)});
  expect(result('TC-002').build).toBe(build(1));
});

test('no start seen: TEST_BUILD, without asking', async () => {
  await run(['--case', 'TC-002'], ['p'], {TEST_BUILD: build(1)});
  expect(open('TC-002', 1)).toEqual([]);
});

test('no tablet and no TEST_BUILD: asks once for the whole run', async () => {
  fs.rmSync(at('tablet'));
  const out = await run([], ['p', 'p', build(1), 'p']);
  expect(out).toContain('Settings → Apps → Plugins');
  expect(open('TC-001', 1)).toEqual([]);
  expect(open('TC-002', 1)).toEqual([]);
});

test('a typed version with no known commit is asked again, and kept if repeated', async () => {
  const out = await run(['--case', 'TC-002'], ['p', '', '1.0.0+main.abcdef0', '1.0.0+main.abcdef0']);
  expect(out).toContain('no commit');
  expect(result('TC-002')).toMatchObject({build: '1.0.0+main.abcdef0', code: null});
});

test('quitting partway records the build too; resuming on it asks only the rest', async () => {
  await run(['--case', 'TC-001'], ['p', 'q'], {TEST_BUILD: build(1)});
  expect(result('TC-001')).toMatchObject({build: build(1), checks: [{status: 'pass'}]});
  await run(['--pending'], ['p', 'p'], {TEST_BUILD: build(1)}); // TC-001's second check, TC-002
  expect(open('TC-001', 1)).toEqual([]);
});

test('resuming on another build starts the case over', async () => {
  await run(['--case', 'TC-001'], ['p', 'q'], {TEST_BUILD: build(0)});
  const out = await run(['--pending'], ['p', 'p', 'p'], {TEST_BUILD: build(1)});
  expect(out).toContain('starts over');
  expect(open('TC-001', 1)).toEqual([]);
});

test('resuming after a step changed starts the case over, even if its checks are the same', async () => {
  await run(['--case', 'TC-001'], ['p', 'q'], {TEST_BUILD: build(1)});
  fs.writeFileSync(casesFile(), fs.readFileSync(casesFile(), 'utf8').replace('Tap it again.', 'Hold it.'));
  await run(['--pending'], ['p', 'p', 'p'], {TEST_BUILD: build(1)});
  expect(open('TC-001', 1)).toEqual([]);
});

test('resuming a result that has no build starts the case over', async () => {
  fs.writeFileSync(casesFile(), CASES.replace('expect: It closes.\n', 'expect: It closes.\nlast_result: {date: 2026-12-01, checks: [{status: pass, note: null}]}\n'));
  await run(['--pending'], ['p', 'p', 'p'], {TEST_BUILD: build(1)});
  expect(open('TC-001', 1)).toEqual([]);
});

test('another build loaded in the middle of a case starts it over: one result never mixes two', async () => {
  fs.writeFileSync(at('buffer'), started(build(0)));
  const out = await run(['--case', 'TC-001'], ['p', thenStarts(build(1), 'p'), 'f', 'broken', '', 'p']);
  expect(out).toContain('starts over');
  expect(result('TC-001')).toMatchObject({build: build(1), checks: [{status: 'fail', note: 'broken'}, {status: 'pass'}]});
});

test('a build loaded while the tablet was unplugged is noticed when it is back', async () => {
  fs.writeFileSync(at('buffer'), started(build(0)));
  await run(['--case', 'TC-002'], [async () => {
    fs.rmSync(at('tablet'));
    process.kill(Number(fs.readFileSync(at('capture'), 'utf8')));
    await pause(300);
    fs.writeFileSync(at('buffer'), started(build(1)));
    fs.writeFileSync(at('tablet'), '');
    await pause(500);
    return 'p';
  }]);
  expect(result('TC-002').build).toBe(build(1));
});

test('a new result drops the old one\'s acceptance; quitting before any answer leaves it', async () => {
  const old = '{date: 2026-12-01, checks: null, accepted: {date: 2026-12-02, code: x, steps: y, why: z}}';
  fs.writeFileSync(casesFile(), CASES.replace('expect: Ink shows.\n', `expect: Ink shows.\nlast_result: ${old}\n`));
  await run(['--case', 'TC-002'], ['q'], {TEST_BUILD: build(1)});
  expect(result('TC-002').accepted.why).toBe('z');
  await run(['--case', 'TC-002'], ['p'], {TEST_BUILD: build(1)});
  expect(Object.keys(result('TC-002')).sort()).toEqual(['build', 'checks', 'code', 'date', 'steps']);
});

test('steps edited during the run: the result keeps the steps as shown, so it no longer counts', async () => {
  await run(['--case', 'TC-002'], [() => {
    fs.writeFileSync(casesFile(), fs.readFileSync(casesFile(), 'utf8').replace('do: Draw.', 'do: Erase.'));
    return 'p';
  }], {TEST_BUILD: build(1)});
  expect(open('TC-002', 1)).toEqual(['steps changed since']);
});
