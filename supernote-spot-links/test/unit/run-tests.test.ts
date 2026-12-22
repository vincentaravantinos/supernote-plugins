// CR-004: what a case needs is shown only when it doesn't follow on from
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
