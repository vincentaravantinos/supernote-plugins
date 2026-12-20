import {PluginCommAPI} from 'sn-plugin-lib';
import {LOG, ELEMENT_TYPES} from '../constants';
import {buildLinkTag} from './tags';

// A stroke link (category 1, solid underline, tap-to-jump) over the strokes
// numbered `controlNums` on `linkPage`, going to `destPage`. Tagged with the
// anchor's id so a tap knows which anchor to spotlight. The SDK recomputes
// the rect from controlTrailNums (SDK_DOC §4).
export async function buildStrokeLinkEl(
  filePath: string,
  linkPage: number,
  destPage: number,
  controlNums: number[],
  anchorId: string,
): Promise<any | null> {
  const cr: any = await PluginCommAPI.createElement(ELEMENT_TYPES.LINK);
  if (!cr?.success || !cr.result) {
    console.error(`${LOG} buildStrokeLinkEl: createElement(LINK) failed`);
    return null;
  }
  const el: any = cr.result;
  el.link = {
    category: 1,
    X: 1, Y: 1, width: 1, height: 1, // placeholder — SDK recomputes from controlTrailNums
    page: linkPage,
    style: 0,       // solid underline
    linkType: 0,    // note-page link
    destPath: filePath,
    destPage,
    fontSize: 0, fullText: '', showText: '', italic: 0,
    controlTrailNums: controlNums,
  };
  el.pageNum = linkPage;
  el.userData = buildLinkTag(anchorId);
  return el;
}
