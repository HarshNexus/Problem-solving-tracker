export {};
type Pending = { payload: Record<string, unknown>; attempts: number };
const API = 'https://leetmvp.onrender.com/api';

async function refresh() {
  const { refreshToken } = await chrome.storage.local.get('refreshToken');
  if (!refreshToken) return false;
  const response = await fetch(`${API}/auth/extension/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken, clientId: chrome.runtime.id }) });
  if (!response.ok) { await chrome.storage.local.remove(['accessToken', 'refreshToken', 'user']); return false; }
  const body = await response.json();
  await chrome.storage.local.set({ accessToken: body.data.accessToken, user: body.data.user });
  return true;
}

async function sync(item: Pending, path = '/problems/solved') {
  let { accessToken } = await chrome.storage.local.get('accessToken');
  if (!accessToken) throw new Error('Not connected');
  const url=`${API}${path}`; console.log('[DSA Tracker] Background sending solved problem to backend'); console.log('[DSA Tracker] Backend URL:',url); let response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(item.payload) });
  if (response.status === 401 && await refresh()) {
    ({ accessToken } = await chrome.storage.local.get('accessToken'));
    response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(item.payload) });
  }
  const body=await response.clone().json().catch(()=>({})); console.log('[DSA Tracker] Backend response status:',response.status); console.log('[DSA Tracker] Backend response body:',body); if (!response.ok) throw new Error(body?.error?.message||'Unable to sync problem'); return body;
}

async function flush() { const { pending = [] } = await chrome.storage.local.get({ pending: [] }); const left: Pending[] = []; for (const item of pending as Pending[]) { try { await sync(item); } catch (error) { console.error('[DSA Tracker] Backend ingestion failed:',error instanceof Error?error.message:error); if (item.attempts < 5) left.push({ ...item, attempts: item.attempts + 1 }); } } await chrome.storage.local.set({ pending: left }); return left.length===0; }
let queueLock: Promise<unknown> = Promise.resolve();
function withQueueLock<T>(task: () => Promise<T>): Promise<T> { const result = queueLock.then(task, task); queueLock = result.then(() => undefined, () => undefined); return result; }
chrome.runtime.onInstalled.addListener(() => withQueueLock(flush));
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => { if (message.type === 'RELOAD_EXTENSION') { chrome.runtime.reload(); return; } if (message.type === 'IMPORT_HISTORY') { void importHistory(); sendResponse({ started: true }); return; } if (message.type === 'IMPORT_PROGRESS') { void setPlatform('LeetCode', { state: 'running', found: message.found }); return; } if (message.type !== 'ACCEPTED_SUBMISSION') return; console.log('[DSA Tracker] Background received solved payload:',message.payload); withQueueLock(async () => { const { pending = [] } = await chrome.storage.local.get({ pending: [] }); await chrome.storage.local.set({ pending: [...(pending as Pending[]), { payload: {...message.payload,platform:message.payload.platform||'LeetCode'}, attempts: 0 }] }); return flush(); }).then(synced => sendResponse({ success: synced, message: synced?'Accepted problem synchronized':'Accepted problem queued for retry', error:synced?undefined:'Backend ingestion failed; retry pending' })).catch(error => sendResponse({ success: false, error: error?.message || 'Unable to queue accepted problem' })); return true; });

// ---- Import past solves --------------------------------------------------------------------------------------------
// Progress lives in chrome.storage so the popup and the dashboard (via bridge.ts) can show it.
type PlatformState = { state: 'running' | 'done' | 'error' | 'unsupported'; found?: number; imported?: number; message?: string };
type ImportStatus = { running: boolean; startedAt: number; platforms: Record<string, PlatformState> };
async function setPlatform(name: string, patch: PlatformState, running = true) {
  const { importStatus } = await chrome.storage.local.get('importStatus') as { importStatus?: ImportStatus };
  const status: ImportStatus = importStatus ?? { running, startedAt: Date.now(), platforms: {} };
  status.running = running; status.platforms[name] = { ...status.platforms[name], ...patch };
  await chrome.storage.local.set({ importStatus: status });
}
type Item = Record<string, unknown>;
const waitForTab = async (tabId: number) => { for (let i = 0; i < 60; i++) { if ((await chrome.tabs.get(tabId)).status === 'complete') return; await new Promise(r => setTimeout(r, 500)); } };
// Ask a leetcode.com tab to read the history. Content scripts only exist in tabs opened after the extension loaded, so fall back to a fresh tab.
async function fetchViaTab(tabId: number): Promise<{ items?: Item[]; error?: string } | undefined> {
  for (let i = 0; i < 8; i++) {
    try { return await chrome.tabs.sendMessage(tabId, { type: 'IMPORT_FETCH_LEETCODE' }); }
    catch { await new Promise(r => setTimeout(r, 600)); }
  }
}
async function readLeetCodeHistory(): Promise<Item[]> {
  const [existing] = await chrome.tabs.query({ url: 'https://leetcode.com/*' });
  let result = existing?.id !== undefined ? await fetchViaTab(existing.id) : undefined;
  if (!result) {
    const tab = await chrome.tabs.create({ url: 'https://leetcode.com/problemset/', active: false });
    try { await waitForTab(tab.id!); result = await fetchViaTab(tab.id!); } finally { await chrome.tabs.remove(tab.id!).catch(() => {}); }
  }
  if (!result) throw new Error('Could not reach a leetcode.com tab. Open leetcode.com, refresh it, and try again.');
  if (result.error) throw new Error(result.error);
  return result.items ?? [];
}
async function importLeetCode() {
  await setPlatform('LeetCode', { state: 'running', found: 0, imported: 0 });
  const items = await readLeetCodeHistory();
  let imported = 0;
  for (let i = 0; i < items.length; i += 200) {
    const body = await sync({ payload: { items: items.slice(i, i + 200) }, attempts: 0 }, '/problems/import');
    imported += body?.data?.imported ?? 0;
    await setPlatform('LeetCode', { state: 'running', found: items.length, imported });
  }
  await setPlatform('LeetCode', { state: 'done', found: items.length, imported });
}
async function importHistory() {
  const { importStatus } = await chrome.storage.local.get('importStatus') as { importStatus?: ImportStatus };
  if (importStatus?.running && Date.now() - importStatus.startedAt < 15 * 60 * 1000) return;   // already running
  await chrome.storage.local.set({ importStatus: { running: true, startedAt: Date.now(), platforms: {} } });
  // GeeksforGeeks and Code360 don't expose a history API we can rely on yet.
  await setPlatform('GeeksforGeeks', { state: 'unsupported', message: 'Not available yet' });
  await setPlatform('Code360', { state: 'unsupported', message: 'Not available yet' });
  try { await importLeetCode(); }
  catch (error) { const message = error instanceof Error ? error.message : 'Import failed'; await setPlatform('LeetCode', { state: 'error', message: message === 'Unable to sync problem' ? 'Your history was read, but the server could not save it. Make sure the latest backend is deployed.' : message }); }
  const { importStatus: latest } = await chrome.storage.local.get('importStatus') as { importStatus?: ImportStatus };
  await chrome.storage.local.set({ importStatus: { ...latest, running: false } });
}
