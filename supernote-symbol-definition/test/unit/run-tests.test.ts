// CR-051: expectations sit at the step where they're checked; the runner
// shows the actions leading up to each one, then asks for it right there.
const {chunks, expectations, isPending, remainingChunks} = require('../../scripts/test-cases-lib');

const tc = (steps: any[], checks: any[] | null = null) =>
  ({data: {id: 'TC-X', steps, last_result: {date: null, checks}}});

const sample = tc([
  'Open a note.',
  'Define a term.',
  {do: 'Tap the reference.', expect: 'It jumps to the term.'},
  'Go back.',
  {do: 'Lasso it and press X.', expect: ['A message appears.', 'Nothing is created.']},
  'Close the note.',
]);

test('actions are grouped with the next expectation, numbered as steps', () => {
  expect(chunks(sample)).toEqual([
    {steps: [{n: 1, text: 'Open a note.'}, {n: 2, text: 'Define a term.'}, {n: 3, text: 'Tap the reference.'}],
     expect: ['It jumps to the term.'], firstCheck: 0},
    {steps: [{n: 4, text: 'Go back.'}, {n: 5, text: 'Lasso it and press X.'}],
     expect: ['A message appears.', 'Nothing is created.'], firstCheck: 1},
    {steps: [{n: 6, text: 'Close the note.'}], expect: [], firstCheck: 3},
  ]);
});

test('every expectation is one check, in step order', () => {
  expect(expectations(sample)).toEqual(['It jumps to the term.', 'A message appears.', 'Nothing is created.']);
});

test('pending until every expectation has a result', () => {
  const two = [{status: 'pass', note: null}, {status: 'pass', note: null}];
  expect(isPending(tc(sample.data.steps, two))).toBe(true);
  expect(isPending(tc(sample.data.steps, [...two, {status: 'fail', note: null}]))).toBe(false);
});

test('resume starts in the chunk of the first unanswered check, asking only what is left', () => {
  const partial = tc(sample.data.steps, [{status: 'pass', note: null}, {status: 'pass', note: null}]);
  expect(remainingChunks(partial)).toEqual([
    {steps: [{n: 4, text: 'Go back.'}, {n: 5, text: 'Lasso it and press X.'}],
     expect: ['Nothing is created.'], firstCheck: 2},
  ]);
});

test('a fresh case asks everything; a done case nothing', () => {
  expect(remainingChunks(tc(sample.data.steps)).map((c: any) => c.firstCheck)).toEqual([0, 1]);
  const done = Array(3).fill({status: 'pass', note: null});
  expect(remainingChunks(tc(sample.data.steps, done))).toEqual([]);
});

test('a case in the old format, or with nothing to check, is reported instead of run', () => {
  const {formatError} = require('../../scripts/test-cases-lib');
  expect(formatError({data: {id: 'TC-1', steps: ['a'], expected: ['b']}})).toMatch(/TC-1/);
  expect(formatError({data: {id: 'TC-2', steps: ['a']}})).toMatch(/TC-2/);
  expect(formatError(sample)).toBeNull();
});

// CR-053: on a Fail, the runner saves what a diagnosis needs.
const {logSlice, failureReport} = require('../../scripts/test-cases-lib');

test("a case's log slice starts at its own start marker (the last one)", () => {
  const log = [
    'a', '12:00 I/TestRunner( 1): === TC-X start', 'b',
    '12:01 I/TestRunner( 1): === TC-Y start', 'c',
    '12:02 I/TestRunner( 1): === TC-X start', 'd', 'e',
  ].join('\n');
  expect(logSlice(log, 'TC-X')).toBe('12:02 I/TestRunner( 1): === TC-X start\nd\ne');
  expect(logSlice(log, 'TC-Z')).toBe(log); // no marker: keep everything
});

test('the failure report names the case, the steps done, the failed check, the note and the log', () => {
  const chunk = {steps: [{n: 4, text: 'Go back.'}, {n: 5, text: 'Lasso it and press X.'}], expect: ['A message appears.'], firstCheck: 1};
  const r = failureReport({tc: {data: {id: 'TC-X', title: 'Thing', steps: sample.data.steps}}, chunk, check: 'A message appears.', note: 'no message', logFile: 'test-logs/x.log', runLog: 'test-logs/run.log'});
  expect(r).toContain('TC-X — Thing');
  expect(r).toContain('1. Open a note.');
  expect(r).toContain('5. Lasso it and press X.');
  expect(r).not.toContain('6. Close the note.');
  expect(r).toContain('A message appears.');
  expect(r).toContain('no message');
  expect(r).toContain('test-logs/x.log');
  expect(r).toContain('test-logs/run.log'); // earlier cases set up the state
});

// Saving must never overwrite a case edited while the run was going: only
// the results are written back, into the case as it is now.
const {mergeResult} = require('../../scripts/test-cases-lib');

test('saving keeps the current steps and writes only the results', () => {
  const loaded = {id: 'TC-X', steps: [{do: 'a', expect: 'old'}], last_result: {date: 'd', checks: [{status: 'pass'}]}};
  const fresh = {id: 'TC-X', steps: [{do: 'a', expect: 'old'}, 'new step'], last_result: null};
  expect(mergeResult(fresh, loaded)).toEqual({...fresh, last_result: loaded.last_result});
});

test('results recorded against different checks are dropped, not misapplied', () => {
  const loaded = {id: 'TC-X', steps: [{do: 'a', expect: 'old'}], last_result: {date: 'd', checks: [{status: 'pass'}]}};
  const fresh = {id: 'TC-X', steps: [{do: 'a', expect: 'changed'}], last_result: null};
  expect(mergeResult(fresh, loaded).last_result).toEqual({date: null, checks: null});
});

// CR-053: the run's logcat capture survives the tablet dropping off
// (build push, sleep, unplugging): it waits for the device and resumes.
const {keepAlive} = require('../../scripts/test-cases-lib');
const {EventEmitter} = require('events');

test('a capture that stops waits for the tablet and resumes, marking the gap', async () => {
  const started: boolean[] = [];
  const notes: string[] = [];
  let release: () => void = () => {};
  const children: any[] = [];
  const cap = keepAlive({
    start: (resumed: boolean) => { started.push(resumed); const c = new EventEmitter(); (c as any).kill = () => {}; children.push(c); return c; },
    waitForDevice: () => new Promise<void>(r => { release = r; }),
    note: (t: string) => notes.push(t),
  });
  children[0].emit('exit');           // the tablet dropped off
  expect(started).toEqual([false]);   // not restarted before it's back
  release();
  await new Promise(r => setImmediate(r));
  expect(started).toEqual([false, true]);
  expect(notes).toEqual([expect.stringMatching(/stopped/), expect.stringMatching(/resumed/)]);
  cap.stop();
  children[1].emit('exit');           // stopping on purpose doesn't restart
  release();
  await new Promise(r => setImmediate(r));
  expect(started).toEqual([false, true]);
});

// CR-070: a little celebration once no manual case is left to test.
describe('celebration', () => {
  const {celebration} = require('../../scripts/test-cases-lib');
  const done = (id: string, statuses: string[]) =>
    ({data: {id, steps: statuses.map((_, i) => ({do: `a${i}`, expect: `e${i}`})),
      last_result: {date: '2026-12-16', checks: statuses.map(status => ({status, note: null}))}}});

  test('nothing while a case is still pending', () => {
    expect(celebration([done('TC-1', ['pass']), {...done('TC-2', ['pass', 'pass']), data: {...done('TC-2', ['pass', 'pass']).data, last_result: {date: null, checks: [{status: 'pass', note: null}]}}}])).toBeNull();
  });

  test('all done and passed: celebrates with a 🎉', () => {
    const msg = celebration([done('TC-1', ['pass']), done('TC-2', ['pass', 'skip'])]);
    expect(msg).toContain('🎉');
    expect(msg).toContain('2 case(s)');
    expect(msg).not.toMatch(/fail/i);
  });

  test('all done with fails: still celebrates, but names every failed case', () => {
    const msg = celebration([done('TC-1', ['pass', 'fail']), done('TC-2', ['pass']), done('TC-3', ['fail'])]);
    expect(msg).toContain('🎉');
    expect(msg).toContain('2 case(s) failed: TC-1, TC-3');
  });
});

// CR-071: each case's header says how far along the run is.
describe('progress', () => {
  const {progress} = require('../../scripts/test-cases-lib');

  test('first case: nothing done yet, all left', () => {
    expect(progress(0, 49)).toBe('Case 1 of 49 · 0% done · 49 left');
  });

  test('counts the cases finished before this one', () => {
    expect(progress(11, 49)).toBe('Case 12 of 49 · 22% done · 38 left');
  });

  test('last case: one left', () => {
    expect(progress(48, 49)).toBe('Case 49 of 49 · 97% done · 1 left');
  });
});

// CR-075: what a case needs is shown only when it doesn't follow on from
// the case before it in the suite.
describe('needs', () => {
  const {isIsolated, needsText} = require('../../scripts/test-cases-lib');
  const suite = ['TC-1', 'TC-2', 'TC-3', 'TC-4'];
  // The cases of a run that show their needs, in run order.
  const shown = (run: string[], single = false) =>
    run.filter((id, i) => isIsolated(id, {single, suite, previous: run[i - 1] ?? null}));

  test('a full run never shows them', () => {
    expect(shown(suite)).toEqual([]);
  });

  test('--case always shows them, even for the first case', () => {
    expect(shown(['TC-1'], true)).toEqual(['TC-1']);
    expect(shown(['TC-3'], true)).toEqual(['TC-3']);
  });

  test('a pending or resumed run shows them after each gap only', () => {
    expect(shown(['TC-3', 'TC-4'])).toEqual(['TC-3']);
    expect(shown(['TC-1', 'TC-2', 'TC-4'])).toEqual(['TC-4']);
    expect(shown(['TC-2', 'TC-4'])).toEqual(['TC-2', 'TC-4']);
  });

  test('lists every need, or says there is none', () => {
    const text = needsText({data: {needs: ['A note with 2 pages.', 'Term A on page 1.']}});
    expect(text).toContain('- A note with 2 pages.');
    expect(text).toContain('- Term A on page 1.');
    expect(needsText({data: {needs: []}})).toMatch(/nothing/i);
  });

  test('a case without needs says they are missing, not that it needs nothing', () => {
    expect(needsText({data: {}})).toMatch(/not written/i);
    expect(needsText({data: {}})).not.toMatch(/nothing/i);
  });

  // Read as text: Jest can't load `yaml` (see test-cases-lib.js).
  test('every manual case in TEST_CASES.md has needs', () => {
    const {readFileSync} = require('fs');
    const {join} = require('path');
    const md: string = readFileSync(join(__dirname, '../../TEST_CASES.md'), 'utf8');
    const manual = [...md.matchAll(/```yaml\n([\s\S]*?)\n```/g)].map(m => m[1]).filter(b => /^steps:/m.test(b));
    expect(manual.length).toBeGreaterThan(0);
    const missing = manual.filter(b => !/^needs:/m.test(b)).map(b => b.match(/^id: (.*)/m)![1]);
    expect(missing).toEqual([]);
  });
});
