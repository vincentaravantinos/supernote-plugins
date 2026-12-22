import {versionName} from '../PluginConfig.json';

export const LOG = '[SpotLinks]';

// In the log lines: which build is running (branch + commit, stamped into
// PluginConfig.json by scripts/build-branch.sh).
export const BUILD_TAG = versionName;

// The plugin's only button (REQ-010), on the lasso toolbar (type 2).
export const BTN_ANCHOR_ID   = 301;
export const BTN_ANCHOR_NAME = 'Spot';

export const PERM_FILE_WRITE  = 'plugin.permission.FILE:WRITE';
export const PERM_FILE_DELETE = 'plugin.permission.FILE:DELETE';
export const PERM_FILE_READ   = 'plugin.permission.FILE:READ';

// SDK element type codes (from getElements / getLassoElements).
export const ELEMENT_TYPES = {
  STROKE: 0,
  PICTURE: 200,
  TEXT: 500,
  LINK: 600,
  GEO: 700,
};

// ---- userData tags ----------------------------------------------------------
// SL_A:<id>                     → every stroke of an anchor's ink
// SL_M:<id>:<page>:<n1,n2,…>    → the ⊙ next to it; page + numInPage of the
//                                 anchor's strokes when written, which tells
//                                 the original from a pasted copy (the copy
//                                 carries the same tags but gets new numbers;
//                                 uuids change on every read — SDK_DOC §1)
// SL_L:<id>                     → a link element going to anchor <id>
// SL_P:<token>                  → the near-invisible dot a link also covers
export const TAG_ANCHOR = 'SL_A:';
export const TAG_MARK   = 'SL_M:';
export const TAG_LINK   = 'SL_L:';
export const TAG_PAD    = 'SL_P:'; // + a unique token: the dot that widens a link's underline

// ⊙ TEXT element right of an anchor (REQ-210). Same size/offset as
// TermDefinition's ≝, tuned on-device there.
// Must be in the tablet's main font (like TermDefinition's ≝, same Unicode
// block): ⊙ came from a fallback font and was cut off at the top.
export const MARK_GLYPH     = '⊙';
export const MARK_FONT_SIZE = 40;
export const MARK_SIZE      = 50; // px
export const MARK_OFFSET_X  = 56; // px

// B-091 (TermDefinition): how long a finger tap waits for one of our buttons
// to be pressed before reacting.
export const TAP_BUTTON_WINDOW_MS = 250;
// B-015: a link naming another path (renamed/copied note): the tablet looks
// it up (~1.6 s, 5 s+ seen) and, for a copy, asks which note; wait this
// long for its jump, then step aside. Kept short: our "Working…" view covers
// that question meanwhile (B-016).
export const HOST_LOOKUP_MS = 3000;
// B-015: a tap still short of its spotlight after this long is dead (e.g.
// the Note app crashed under it); the next tap clears it.
export const TAP_STALE_MS = 30000; // > HOST_LOOKUP_MS + the work after it
