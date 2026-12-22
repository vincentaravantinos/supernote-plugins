#!/usr/bin/env node
// Is every manual test case passed on the code about to be released, with
// its current steps? (PCR-017) Lists each one that isn't, and exits 1 until
// it is re-run or accepted by name. It doesn't judge which cases a change
// affects: that is the user's call.
// Usage: node scripts/release-check.js <app-folder>
//        node scripts/release-check.js --accept <app-folder>
//          the user goes through the list and types the id of each case
//          they accept without a re-run, and why. Only in a terminal.
// Compares with the last commit (HEAD) of the current checkout.
'use strict';

const readline = require('node:readline/promises');
const { codeFingerprint, stepsFingerprint, openReasons, isAccepted, loadCases, accept } = require('./test-record');

function review(app, code) {
  const all = loadCases(app);
  const manual = all.filter(c => !c.outline && !c.verification);
  const open = manual.map(data => ({ data, reasons: openReasons(data, code) })).filter(c => c.reasons.length > 0);
  return {
    outlines: all.filter(c => c.outline),
    manual,
    accepted: open.filter(c => isAccepted(c.data, code)),
    open: open.filter(c => !isAccepted(c.data, code)),
  };
}

const describe = ({ data, reasons }) => `  ${data.id}  ${data.title}\n          ${reasons.join('; ')}`;

async function askEach(app, code, open) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let why = '';
  console.log('Type the case\'s id to accept it without a re-run. Enter alone leaves it to be re-run.');
  for (const c of open) {
    console.log(`\n${describe(c)}`);
    const typed = (await rl.question('Accept? ')).trim().toUpperCase();
    if (typed !== c.data.id) { console.log('Left to be re-run.'); continue; }
    let reason = '';
    while (!reason) reason = (await rl.question(why ? `Why? (Enter = "${why}") ` : 'Why? ')).trim() || why;
    why = reason;
    accept(app, c.data.id, { date: new Date().toISOString().slice(0, 10), code, steps: stepsFingerprint(c.data.steps), why });
  }
  rl.close();
}

async function main() {
  const args = process.argv.slice(2);
  const accepting = args[0] === '--accept';
  if (accepting) args.shift();
  const app = (args[0] ?? '').replace(/\/$/, '');
  if (!app || app.startsWith('-') || args.length !== 1) {
    console.error('usage: node scripts/release-check.js [--accept] <app-folder>');
    process.exit(2);
  }
  if (accepting && !process.stdin.isTTY) {
    console.error('--accept is for the user, in their own terminal.');
    process.exit(2);
  }
  const code = codeFingerprint(app, 'HEAD');
  let state = review(app, code);
  if (accepting && state.open.length > 0) {
    await askEach(app, code, state.open);
    state = review(app, code);
    console.log('');
  }
  const { manual, accepted, open, outlines } = state;
  console.log(`${app}: ${manual.length - accepted.length - open.length} of ${manual.length} manual cases passed on this code with their current steps.`);
  if (accepted.length > 0) {
    console.log(`\nAccepted without that (${accepted.length}):`);
    for (const c of accepted) console.log(`${describe(c)}\n          accepted ${c.data.last_result.accepted.date}: ${c.data.last_result.accepted.why}`);
  }
  if (open.length > 0) console.log(`\nTo re-run or accept (${open.length}):\n${open.map(describe).join('\n')}`);
  if (outlines.length > 0) console.log(`\nFor information, not written as test cases yet: ${outlines.map(c => c.id).join(', ')}`);
  const ok = manual.length > 0 && open.length === 0;
  console.log(ok ? '\nREADY: nothing left to re-run or accept.' : '\nNOT READY for release.');
  process.exit(ok ? 0 : 1);
}

main().catch(e => { console.error(`STOPPED: ${e.message}`); process.exit(1); });
