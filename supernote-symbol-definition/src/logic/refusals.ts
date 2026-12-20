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
// Re-lasso first: the tablet won't move the still-open lasso after the refusal.
export const RIGHT_EDGE_REFUSAL =
  'Too close to the right edge of the page — clear the lasso, lasso the ink again, move it further left, then try again.';

// B-102: some lassoed ink couldn't be read or copied — nothing was changed.
export const INK_NOT_COPIED_REFUSAL =
  "Couldn't copy all of the lassoed ink — nothing was changed. Try again.";

// B-102: the copies didn't land, so the original ink was kept. Copies that
// did land may show on top of it.
export const INK_KEPT_FAILURE =
  "Couldn't save the change — your ink was kept. If some ink now shows twice, undo, then try again.";

// B-105: the lassoed ink couldn't be found again on the page after the
// save (e.g. moved or changed meanwhile) — nothing was changed.
export const LASSO_LOST_REFUSAL =
  "Couldn't find the lassoed ink on the page anymore — nothing was changed. Clear the lasso, lasso the ink again, then try again.";
