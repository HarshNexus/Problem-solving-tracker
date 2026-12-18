// Content script on leetcode.com, geeksforgeeks.org and naukri.com/code360: the background asks it to run an import here, where requests are same-origin and carry the user's session.
import { fetchLeetCodeHistory } from './importers/leetcode';
import { fetchGfgHistory, rememberGfgHandle } from './importers/gfg';
import { fetchCode360History } from './importers/code360';
const fetchers: Record<string, (onProgress: (found: number) => void, since?: string) => Promise<unknown[]>> = { LeetCode: fetchLeetCodeHistory, GeeksforGeeks: fetchGfgHistory, Code360: fetchCode360History };
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const fetchHistory = message.type === 'IMPORT_FETCH' ? fetchers[message.platform] : undefined;
  if (!fetchHistory) return;
  fetchHistory(found => { chrome.runtime.sendMessage({ type: 'IMPORT_PROGRESS', platform: message.platform, found }).catch(() => {}); }, message.since)
    .then(items => sendResponse({ items }))
    .catch(error => sendResponse({ error: error instanceof Error ? error.message : 'Import failed' }));
  return true;
});
rememberGfgHandle();
export {};
