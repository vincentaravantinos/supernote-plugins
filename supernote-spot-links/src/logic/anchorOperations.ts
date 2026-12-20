// REQ-020–140: which operations a lasso selection offers. Pure: the Anchor
// button runs the one it gets, or lists several (structure check:
// test/structure/anchor-button.test.ts).
import {ELEMENT_TYPES} from '../constants';
import {MSG} from './refusals';
import {instanceCount, isAnchorElement} from './anchors';

export type AnchorOp = 'create' | 'link' | 'redefine' | 'linkThere';

export interface AnchorOpOption {
  op: AnchorOp;
  label: string;
}

const LABELS: Record<AnchorOp, string> = {
  create: 'Create spot',
  link: 'Link to spot',
  redefine: 'Redefine spot',
  linkThere: 'Link there',
};
const option = (op: AnchorOp): AnchorOpOption => ({op, label: LABELS[op]});

export type Classification =
  | {kind: 'ops'; ops: AnchorOpOption[]}
  | {kind: 'refusal'; message: string};

// `linkStarted`: a "Link to anchor" is waiting in this same note (REQ-110).
// `unchanged`: the selection, ⊙ aside, is empty or exactly the spot's current
// ink (anchors.ts isUnchanged) — no Redefine then (REQ-100).
export function classify(selection: any[], linkStarted: boolean, unchanged = false): Classification {
  if (selection.length === 0) return {kind: 'refusal', message: MSG.noSelection};
  const instances = instanceCount(selection);
  const handwritingOnly = selection.every(el => el?.type === ELEMENT_TYPES.STROKE || isAnchorElement(el));
  if (instances > 1) return {kind: 'refusal', message: MSG.oneAnchor};                       // REQ-120
  if (instances === 1) {
    if (!handwritingOnly) return {kind: 'refusal', message: MSG.anchorInkOnly};              // REQ-130
    const ops = [...(unchanged ? [] : [option('redefine')]), ...(linkStarted ? [option('linkThere')] : [])]; // REQ-100/110
    if (ops.length === 0) return {kind: 'refusal', message: MSG.nothingToDo};                // REQ-140
    return {kind: 'ops', ops};
  }
  return {kind: 'ops', ops: [...(handwritingOnly ? [option('create')] : []), option('link')]}; // REQ-080/090
}
