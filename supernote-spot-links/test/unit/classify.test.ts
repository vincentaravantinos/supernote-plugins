// REQ-020–140: what a selection offers. Reference: SPEC.md's own cases.
import {classify} from '../../src/logic/anchorOperations';
import {MSG} from '../../src/logic/refusals';

const stroke = (userData = '') => ({type: 0, userData, numInPage: Math.random()});
const mark = (id: string) => ({type: 500, userData: `SL_M:${id}:0:1,2`, numInPage: Math.random()});
const text = () => ({type: 500, userData: '', numInPage: 99});
const geo = () => ({type: 700, userData: '', numInPage: 98});
const link = () => ({type: 600, userData: 'SL_L:a9', numInPage: 97});
const ops = (c: any) => c.kind === 'ops' ? c.ops.map((o: any) => o.op) : c.message;

test('plain handwriting: Create anchor and Link to anchor (REQ-080/090)', () => {
  expect(ops(classify([stroke(), stroke()], false))).toEqual(['create', 'link']);
});
test('any other content without a spot: Create spot only, no Link (REQ-080/090)', () => {
  expect(ops(classify([text()], false))).toEqual(['create']);
  expect(ops(classify([geo()], false))).toEqual(['create']);
  expect(ops(classify([stroke(), text()], false))).toEqual(['create']);
});
test('linked handwriting: Create spot and Link to spot (REQ-080/090)', () => {
  expect(ops(classify([stroke(), stroke(), link()], false))).toEqual(['create', 'link']);
});
test('an anchor, no link started: Redefine only, runs directly (REQ-100, REQ-020)', () => {
  expect(ops(classify([stroke('SL_A:a1'), mark('a1')], false))).toEqual(['redefine']);
  expect(ops(classify([stroke('SL_A:a1'), stroke()], false))).toEqual(['redefine']);
  expect(ops(classify([mark('a1')], false))).toEqual(['redefine']);
});
test('an anchor with a link started: Redefine and Link there (REQ-110)', () => {
  expect(ops(classify([stroke('SL_A:a1'), stroke()], true))).toEqual(['redefine', 'linkThere']);
});
test('two anchors refused (REQ-120) — also an original and its pasted copy', () => {
  expect(ops(classify([stroke('SL_A:a1'), stroke('SL_A:a2')], true))).toBe(MSG.oneAnchor);
  expect(ops(classify([stroke('SL_A:a1'), mark('a1'), stroke('SL_A:a1'), mark('a1')], false))).toBe(MSG.oneAnchor);
});
test('a spot with other content: Redefine, not refused (REQ-100)', () => {
  expect(ops(classify([stroke('SL_A:a1'), mark('a1'), text()], false))).toEqual(['redefine']);
  expect(ops(classify([{type: 500, userData: 'SL_A:a1', numInPage: 5}, geo()], false))).toEqual(['redefine']);
});
test('empty selection', () => {
  expect(ops(classify([], false))).toBe(MSG.noSelection);
});

// REQ-100/110/140: a spot lassoed as it is (or only its ⊙) offers no Redefine.
test('unchanged spot, no link started: nothing to do (REQ-100, REQ-140)', () => {
  expect(ops(classify([stroke('SL_A:a1'), mark('a1')], false, true))).toBe(MSG.nothingToDo);
  expect(ops(classify([mark('a1')], false, true))).toBe(MSG.nothingToDo);
});
test('unchanged spot with a link started: only Link there, run directly (REQ-110, REQ-020)', () => {
  expect(ops(classify([stroke('SL_A:a1'), mark('a1')], true, true))).toEqual(['linkThere']);
});
test('changed spot: Redefine as before', () => {
  expect(ops(classify([stroke('SL_A:a1'), stroke()], false, false))).toEqual(['redefine']);
});
