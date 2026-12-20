// Builds note states by driving the plugin's own actions against the fake
// world — the same code paths the user triggers on the tablet.
import {world, PluginFileAPI} from '../fakes/snPluginLib';
import {createAnchor} from '../../src/logic/anchorActions';
import {parseTag} from '../../src/utils/tags';

export function freshWorld(pages = 4): void {
  world.reset();
  world.note(undefined, pages);
}

// A short handwritten "word" at (x,y) in page EMR units.
export function writeInk(page: number, x: number, y: number): any {
  return world.addStroke(page, [{x, y}, {x: x + 200, y: y + 600}, {x: x + 100, y: y + 1200}]);
}

export const els = (page: number) => world.note().pages[page];
export const kind = (e: any) => parseTag(e.userData).kind;
export const idOf = (e: any) => (parseTag(e.userData) as any).id;

export function anchorStrokes(page: number, id?: string): any[] {
  return els(page).filter(e => e.type === 0 && kind(e) === 'anchor' && (!id || idOf(e) === id));
}
export function marks(page: number, id?: string): any[] {
  return els(page).filter(e => e.type === 500 && kind(e) === 'mark' && (!id || idOf(e) === id));
}
export function links(page: number): any[] {
  return els(page).filter(e => e.type === 600);
}

// Write ink and make it an anchor. Returns its id.
export async function makeAnchor(page: number, x = 3000, y = 3000): Promise<string> {
  const ink = [writeInk(page, x, y), writeInk(page, x + 1500, y)];
  world.currentPage = page;
  const r = await createAnchor(world.currentFile, page, ink);
  if (r.message) throw new Error(`create refused: ${r.message}`);
  return r.id;
}

// The tablet's own copy-paste / cut-paste: same tags, new numbers.
export async function copyPaste(fromPage: number, toPage: number, id: string): Promise<void> {
  await PluginFileAPI.insertElements(world.currentFile, toPage, [...anchorStrokes(fromPage, id), ...marks(fromPage, id)]);
}
export async function cutPaste(fromPage: number, toPage: number, id: string): Promise<void> {
  const moving = [...anchorStrokes(fromPage, id), ...marks(fromPage, id)];
  world.note().pages[fromPage] = els(fromPage).filter(e => !moving.includes(e));
  await PluginFileAPI.insertElements(world.currentFile, toPage, moving);
}
