// B-100 / REQ-063: a deleted term whose only image is a rough one still
// shows that image in the orphans list. Reference: the file the test
// itself left on the tablet's disk.
import {freshWorld, defineTerm, insertReference, eraseTerm} from '../helpers/scenario';
import {gatherOrphans} from '../../src/logic/resultLists';
import {findPreviewPaths} from '../../src/logic/previewPaths';
import {getOrCreateTable} from '../../src/logic/symbolTable';
import {world} from '../fakes/snPluginLib';

beforeEach(() => freshWorld());

async function onlyRoughImage(id: string): Promise<string> {
  const table = await getOrCreateTable(world.currentFile);
  const clean = table.symbols.find(s => s.id === id)!.previewPath!;
  const rough = clean.replace(/\.png$/, '_rough.png');
  world.files.delete(clean);
  world.files.add(rough);
  return rough;
}

test('orphans list shows a deleted term\'s rough image', async () => {
  const a = await defineTerm(0);
  await insertReference(1, a);
  const rough = await onlyRoughImage(a);
  eraseTerm(0, a);
  const list: any = await gatherOrphans(world.currentFile);
  expect(list.groups[0].previewPath).toBe(rough);
});

test('orphans list still shows the clean image when there is one', async () => {
  const a = await defineTerm(0);
  await insertReference(1, a);
  const clean = (await getOrCreateTable(world.currentFile)).symbols.find(s => s.id === a)!.previewPath!;
  eraseTerm(0, a);
  const list: any = await gatherOrphans(world.currentFile);
  expect(list.groups[0].previewPath).toBe(clean);
});

test('a term that lost its stored path is pointed back at its rough image', async () => {
  const a = await defineTerm(0);
  const rough = await onlyRoughImage(a);
  const table = await getOrCreateTable(world.currentFile);
  delete table.symbols.find(s => s.id === a)!.previewPath;
  const found = (await findPreviewPaths(table))!;
  expect(found.restored.get(a)).toBe(rough);
  // Still retaken by Repair terms, like any rough image (CR-068).
  expect(found.missing.map(m => m.id)).toContain(a);
});
