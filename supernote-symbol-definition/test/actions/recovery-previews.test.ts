// CR-065 / REQ-100: terms recovered on a note with no record get their
// previews back when the images are still on the tablet; otherwise the
// message points at Repair terms. Reference value: the preview path the
// term got when it was defined.
import {freshWorld, defineTerm} from '../helpers/scenario';
import {ensureHealthy, getOrCreateTable, readTable} from '../../src/logic/symbolTable';
import {world} from '../fakes/snPluginLib';

let alerts: string[];
let id: string;
let definedPreview: string;
beforeEach(async () => {
  freshWorld();
  id = await defineTerm(2);
  definedPreview = (await getOrCreateTable(world.currentFile)).symbols.find(s => s.id === id)!.previewPath!;
  expect(definedPreview).toBeTruthy();
  // Same ink, no record: what a copied note looks like to the plugin.
  (global as any).__resetStorage();
  expect(await readTable(world.currentFile)).toBeNull();
  alerts = [];
  (global as any).alert = (m: string) => alerts.push(m);
  world.calls = [];
});

async function recoveredPreview() {
  await ensureHealthy(world.currentFile);
  return (await getOrCreateTable(world.currentFile)).symbols.find(s => s.id === id)!.previewPath;
}

test('image still on the tablet → recovered term shows it, no page visit', async () => {
  expect(await recoveredPreview()).toBe(definedPreview);
  expect(world.calls.filter(c => c.startsWith('jumpToPage') || c === 'lassoElements')).toEqual([]);
  expect(alerts).toEqual(['This note had no term record yet: 1 term found in it and recovered.']);
});

test('image gone → message tells the user to press Repair terms', async () => {
  world.files.delete(definedPreview);
  expect(await recoveredPreview()).toBeUndefined();
  expect(alerts).toEqual(['This note had no term record yet: 1 term found in it and recovered. It has no preview yet: press Terms, then Repair terms to restore it.']);
});
