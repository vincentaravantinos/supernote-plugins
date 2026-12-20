// Every message the plugin shows, in one place (REQ numbers in SPEC.md).
export const MSG = {
  noSelection: 'Please make a selection first.',
  oneAnchor: 'Lasso one spot at a time.',                                          // REQ-120
  anchorInkOnly: 'A spot can only be handwriting. Lasso handwriting only.',        // REQ-130
  nothingToDo: 'Nothing to do here.',                                               // REQ-140
  rightEdge: "There's no room for the ⊙ at the right edge. Move the ink further left and try again.", // REQ-220
  linkGuidance: 'Now go to the spot, lasso it, press Spot and choose "Link there".', // REQ-400
  linkInkGone: 'The ink you chose to link is no longer there. Start again with "Link to spot".', // REQ-440
  cantLink: "This can't be made a link. Lasso handwriting.",                         // REQ-450
  anchorGone: 'This spot no longer exists.',                                        // REQ-530
  busy: 'Busy — please wait.',                                                        // REQ-620
  inkNotCopied: "Couldn't read the lassoed ink. Nothing was changed.",
  inkKept: "Couldn't write the spot. Your ink was left as it was.",
  failed: 'An error occurred.',
};
