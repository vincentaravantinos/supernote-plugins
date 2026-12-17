import {versionName} from '../PluginConfig.json';

export const LOG = '[TermDefinition]';

// In the log lines: which build is running (branch + commit, stamped into
// PluginConfig.json by scripts/build-branch.sh).
export const BUILD_TAG = versionName;

// CR-054: the plugin's only lasso-toolbar button (type 2) — define,
// redefine, assign/detach a definition, recover, find usages (REQ-350).
export const BTN_TERM_OPS_ID   = 201;
export const BTN_TERM_OPS_NAME = 'Term Operations';

// CR-055: the plugin's only toolbar button (type 1) — the Terms picker,
// with Find orphans and Repair terms (REQ-460).
export const BTN_TERMS_ID   = 204;
export const BTN_TERMS_NAME = 'Terms';

export const PERM_FILE_WRITE  = 'plugin.permission.FILE:WRITE';
export const PERM_FILE_DELETE = 'plugin.permission.FILE:DELETE';
export const PERM_FILE_READ   = 'plugin.permission.FILE:READ';

// SDK element type codes (from getElements / getLassoElements).
export const ELEMENT_TYPES = {
  STROKE:             0,
  TITLE:            100,
  PICTURE:          200,
  TEXT:             500,
  TEXT_DIGEST_QUOTE:501,
  TEXT_DIGEST_CREATE:502,
  LINK:             600,
  GEO:              700,
};

// ---- userData tag prefixes -----------------------------------------------
// TD_DEF:    + <id>                  → term anchor stroke (first of term ink)
// TD_DEFM:   + <id>                  → other strokes of the same term
// TD_DEFMARK:+ <id>                  → the ≝ next to a term
// TD_REF:    + <id>:<refId>          → every stroke of one reference instance
// TD_REFPAD: + <id>:<refId>          → a reference's padding dot (CR-041); kept apart from TD_REF so recovery
//                                      doesn't take it for ink (B-072)
// TD_REFLINK:+ <id>:<refId>          → the stroke link (underline) for one reference instance
// TD_DEFLINE:+ <id>                  → the purely-visual underline below a term
// TD_DEFCONTENT:+ <id>               → a term's assigned definition (CR-025)
// TD_WARN:   + <id>:<refId>          → the ⚠ next to an orphaned reference
export const TAG_DEF      = 'TD_DEF:';
export const TAG_DEFM     = 'TD_DEFM:';
export const TAG_DEFMARK  = 'TD_DEFMARK:';
export const TAG_REF      = 'TD_REF:';
export const TAG_REFPAD   = 'TD_REFPAD:';
export const TAG_REFLINK  = 'TD_REFLINK:';
export const TAG_DEFLINE  = 'TD_DEFLINE:';
export const TAG_DEFCONTENT = 'TD_DEFCONTENT:';
export const TAG_WARN     = 'TD_WARN:';

export const SCHEMA_V = 1;

// ≝ TEXT element next to a term (chosen over ≜: clearer on the device).
export const DEFMARK_GLYPH     = '≝';
export const DEFMARK_FONT_SIZE = 40;
export const DEFMARK_SIZE      = 50; // px
export const DEFMARK_OFFSET_X  = 56; // px — extra horizontal gap from the term's strokes (CR-029: roughly DEFMARK_SIZE's own width)

// Purely-visual underline below a term (F-011) — no navigation, unlike
// a reference's stroke-link underline.
export const DEFLINE_PEN_COLOR = 0x00; // black
export const DEFLINE_PEN_TYPE  = 10;   // fineliner (solid)
export const DEFLINE_PEN_WIDTH = 100; // SDK minimum for a GEO_polygon's penWidth
export const DEFLINE_PAD       = 30;   // px — vertical gap below the term's strokes
// B-090: margin (EMR, ≈18 px) around a term's ink when the plugin lassoes
// it for a preview. The host only selects strokes fully inside, ink width
// included, so a rect on the points alone drops border strokes. Must stay
// below DEFLINE_PAD and the ≝'s ~31 px gap, or the underline/≝ get caught.
export const PREVIEW_LASSO_PAD = 150;

// B-091: how long a finger tap waits for one of our buttons to be pressed
// before reacting. A tap on a button in the sidebar's plugin list reaches
// the touch listener too; its press followed the lift by 45–140 ms.
export const TAP_BUTTON_WINDOW_MS = 250;


// Orphan-warning TEXT element styling (⚠ placed near orphaned references).
export const WARN_GLYPH     = '⚠';
export const WARN_FONT_SIZE = 40;
export const WARN_SIZE      = 55;

// Result-list context strip (CR-001, tuned on-device): a page-px window
// this wide, centred on the reference, from ABOVE px over its top to BELOW
// px under its bottom, drawn at SCALE of its real size.
export const RESULT_STRIP_PAGE_WIDTH = 1200;
export const RESULT_STRIP_ABOVE      = 10;
export const RESULT_STRIP_BELOW      = 35;
export const RESULT_STRIP_SCALE      = 0.6;
