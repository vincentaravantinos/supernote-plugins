// CR-048: the one place the duplicate-copies refusal (REQ-048, REQ-078,
// REQ-113) is worded — a verification argument relies on every action
// using it (test/structure).
export function duplicateCopiesRefusal(
  dupPages: number[],
  action: 'redefining' | 'assigning a definition' | 'finding its usages',
): string {
  return `This term has more than one physical copy (pages ${dupPages.map(p => p + 1).join(', ')}) — delete all but one before ${action}.`;
}

// B-098 / REQ-014: define and redefine refuse ink with no room for its ≝.
export const RIGHT_EDGE_REFUSAL =
  'Too close to the right edge of the page — move the ink further left and try again.';
