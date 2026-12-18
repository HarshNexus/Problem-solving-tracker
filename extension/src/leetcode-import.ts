// Content script on leetcode.com: the background asks it to run the import here, where requests are same-origin and carry the user's session.
import { fetchLeetCodeHistory } from './importers/leetcode';
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== 'IMPORT_FETCH_LEETCODE') return;
  fetchLeetCodeHistory(found => { chrome.runtime.sendMessage({ type: 'IMPORT_PROGRESS', found }).catch(() => {}); })
    .then(items => sendResponse({ items }))
    .catch(error => sendResponse({ error: error instanceof Error ? error.message : 'Import failed' }));
  return true;
});
export {};
