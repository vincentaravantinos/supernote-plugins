// SPIKE (PLAN.md step 2) — diagnostic only, removed in step 8.
// Logs stroke identities so we can see whether a stroke's uuid survives
// save/reload/restart and whether a pasted copy gets a new one.
import {PluginCommAPI, PluginFileAPI} from 'sn-plugin-lib';
import {LOG} from './constants';

const short = (el: any) => ({
  uuid: el?.uuid, num: el?.numInPage, type: el?.type, userData: el?.userData ?? null,
});

export async function handleSpikeButton(): Promise<void> {
  try {
    const [pageRes, pathRes]: any[] = await Promise.all([
      PluginCommAPI.getCurrentPageNum(), PluginCommAPI.getCurrentFilePath(),
    ]);
    const page = pageRes?.result; const filePath = pathRes?.result;
    const lassoRes: any = await PluginCommAPI.getLassoElements();
    const lasso: any[] = lassoRes?.success ? (lassoRes.result ?? []) : [];
    try { await PluginCommAPI.setLassoBoxState(2); } catch {}
    console.log(`${LOG} SPIKE page=${page} lasso n=${lasso.length} ${JSON.stringify(lasso.map(short))}`);
    const pageEls: any = await PluginFileAPI.getElements(page, filePath);
    const els: any[] = pageEls?.success ? (pageEls.result ?? []) : [];
    console.log(`${LOG} SPIKE page=${page} getElements n=${els.length} ${JSON.stringify(els.map(short))}`);
  } catch (e) {
    console.log(`${LOG} SPIKE failed: ${e}`);
  }
}
