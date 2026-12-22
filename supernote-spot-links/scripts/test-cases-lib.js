// Pure helpers for run-tests.js (no YAML here: Jest can't load `yaml`'s
// browser build, and these are what the unit tests cover).
//
// CR-051: a step is either a plain action (string) or {do, expect}, where
// expect is one check or a list of them, checked right after that step.
'use strict';

function normalize(step) {
  if (typeof step === 'string') return { text: step, expect: [] };
  const expect = step.expect == null ? [] : Array.isArray(step.expect) ? step.expect : [step.expect];
  return { text: step.do, expect };
}

// Every check of a case, in step order — one last_result.checks entry each.
function expectations(tc) {
  return tc.data.steps.flatMap(s => normalize(s).expect);
}

// Actions grouped up to and including the next step with an expectation;
// actions after the last expectation form a final chunk with none.
function chunks(tc) {
  const out = [];
  let current = [];
  let check = 0;
  tc.data.steps.forEach((s, i) => {
    const { text, expect } = normalize(s);
    current.push({ n: i + 1, text });
    if (expect.length > 0) {
      out.push({ steps: current, expect, firstCheck: check });
      check += expect.length;
      current = [];
    }
  });
  if (current.length > 0) out.push({ steps: current, expect: [], firstCheck: check });
  return out;
}

// A case is fully recorded once every check has an answer from the most
// recent run. Fewer (or none) means pending — never run, or quit partway.
function isPending(tc) {
  const n = tc.data.last_result?.checks?.length ?? 0;
  return n < expectations(tc).length;
}

// The chunks still to ask, resuming at the first unanswered check: a
// partly answered chunk keeps only its unanswered checks.
function remainingChunks(tc) {
  const answered = tc.data.last_result?.checks?.length ?? 0;
  return chunks(tc)
    .filter(c => c.expect.length > 0 && c.firstCheck + c.expect.length > answered)
    .map(c => {
      const skip = Math.max(0, answered - c.firstCheck);
      return { ...c, expect: c.expect.slice(skip), firstCheck: c.firstCheck + skip };
    });
}

// A manual case the runner can't ask anything for — refuse to run rather
// than record empty results over real ones.
function formatError(tc) {
  const { id } = tc.data;
  if (tc.data.expected) return `${id}: uses the old separate \`expected:\` list — put each check on its step (do/expect).`;
  if (expectations(tc).length === 0) return `${id}: no step has an \`expect\` — nothing to check.`;
  return null;
}

// CR-053: the runner marks each case's start in logcat (tag TestRunner).
const START = id => `=== ${id} start`;

// A case's own part of a run's log: from its last start marker on.
function logSlice(text, id) {
  const lines = text.split('\n');
  let from = -1;
  lines.forEach((l, i) => { if (l.includes('TestRunner') && l.endsWith(START(id))) from = i; });
  return from < 0 ? text : lines.slice(from).join('\n');
}

// What a diagnosis needs, in one file: the case, every step done up to
// the failed check, that check, the tester's note, and the logs.
function failureReport({ tc, chunk, check, note, logFile, runLog }) {
  const last = chunk.steps[chunk.steps.length - 1].n;
  const steps = tc.data.steps.slice(0, last).map((s, i) => `${i + 1}. ${normalize(s).text}`);
  return [
    `# Test failure — ${tc.data.id} — ${tc.data.title}`,
    '',
    `Traces to: ${[].concat(tc.data.traces_to ?? []).join(', ')}`,
    '',
    '## Steps done',
    '',
    ...steps,
    '',
    '## Failed check',
    '',
    check,
    '',
    '## Tester note',
    '',
    note || '(none)',
    '',
    '## Logs',
    '',
    `This case's logcat (device + plugin, from the case start): \`${logFile}\``,
    ...(runLog ? [`Whole run so far (earlier cases set up this one's state): \`${runLog}\``] : []),
    '',
  ].join('\n');
}

// Saving: the case as it is in the file *now*, with this run's results —
// never the steps as loaded (a case may have been edited meanwhile). If its
// checks changed, the results no longer apply: drop them.
function mergeResult(fresh, loaded) {
  const same = JSON.stringify(expectations({ data: fresh })) === JSON.stringify(expectations({ data: loaded }));
  return { ...fresh, last_result: same ? loaded.last_result : { date: null, checks: null } };
}

// CR-053: keeps the run's logcat capture alive across the tablet dropping
// off (a build push, sleep, unplugging): when the capture process ends on
// its own, wait for the device and start it again, noting the gap.
function keepAlive({ start, waitForDevice, note }) {
  let stopped = false;
  let child;
  const run = resumed => {
    child = start(resumed);
    child.on('exit', () => {
      if (stopped) return;
      note('--- logcat stopped (tablet disconnected?) — waiting for it ---');
      waitForDevice().then(() => {
        if (stopped) return;
        note('--- logcat resumed ---');
        run(true);
      });
    });
  };
  run(false);
  return { stop: () => { stopped = true; child.kill(); } };
}

// CR-070: once no manual case is left to test, a little celebration —
// fixed text, and it names every case recorded as failed so it never
// hides one. Null while any case is still pending.
function celebration(cases) {
  if (cases.length === 0 || cases.some(isPending)) return null;
  const failed = cases
    .filter(tc => tc.data.last_result.checks.some(c => c.status === 'fail'))
    .map(tc => tc.data.id);
  return [
    '',
    '  🎉🎉🎉  ✨  TEST SUITE COMPLETE  ✨  🎉🎉🎉',
    '',
    `  All ${cases.length} case(s) recorded. That was a long one, well done! 🥳`,
    ...(failed.length > 0 ? [`  ⚠ ${failed.length} case(s) failed: ${failed.join(', ')}`] : []),
    '',
  ].join('\n');
}

// CR-071: where the run stands as a case starts — index counts the cases
// finished before it (0-based), total the cases in this run.
function progress(index, total) {
  const pct = Math.floor((index * 100) / total);
  return `Case ${index + 1} of ${total} · ${pct}% done · ${total - index} left`;
}

// CR-004: a case follows on from the one before it in the suite, so what it
// needs is already there — unless it's run alone (`single`) or that case
// wasn't run just before it. `suite`: every manual case id in run order;
// `previous`: the case run just before this one, or null.
function isIsolated(id, { single, suite, previous }) {
  if (single) return true;
  const i = suite.indexOf(id);
  return i > 0 && suite[i - 1] !== previous;
}

function needsText(tc) {
  const { needs } = tc.data;
  if (!needs) return 'Needs: not written for this case — see the cases before it in TEST_CASES.md.';
  if (needs.length === 0) return 'Needs nothing from earlier cases.';
  return [
    'Needs, before step 1 (from a new note, in this order):',
    ...needs.map(n => `  - ${n}`),
    'If a step closes a list, message or spotlight that isn\'t open, skip that part.',
  ].join('\n');
}

module.exports = { isIsolated, needsText, progress, celebration, normalize, expectations, chunks, isPending, remainingChunks, formatError, START, logSlice, failureReport, mergeResult, keepAlive };
