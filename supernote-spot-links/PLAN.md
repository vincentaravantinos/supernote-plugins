# PLAN — B-004 Relinking a link is refused

1. [x] `test/fakes/snPluginLib.ts` `lassoElements`: also select a link whose
   strokes are all selected, like the tablet (B-004: lassolinknum=1).
2. [x] `test/actions/link.test.ts`: relinking from a real lasso of linked ink
   (strokes + dot + link) is accepted and replaces the link. Fails first.
3. [x] `src/logic/linkActions.ts` `startLink`: ignore LINK elements (not
   refused, not recorded). Other non-strokes stay refused (REQ-450).
