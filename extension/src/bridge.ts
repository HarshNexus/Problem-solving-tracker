// Runs only on the DSA Tracker dashboard. Lets the page see the installed version and ask the extension to reload after an update.
const post = (message: Record<string, unknown>) => window.postMessage({ source: 'dsa-tracker-extension', ...message }, location.origin);
const sendStatus = () => chrome.storage.local.get('importStatus').then(({ importStatus }) => post({ type: 'IMPORT_STATUS', status: importStatus ?? null }));
const announce = () => { post({ type: 'PONG', version: chrome.runtime.getManifest().version }); void sendStatus(); };
chrome.storage.onChanged.addListener(changes => { if (changes.importStatus) post({ type: 'IMPORT_STATUS', status: changes.importStatus.newValue ?? null }); });
window.addEventListener('message', event => {
  if (event.source !== window || event.data?.source !== 'dsa-tracker-page') return;
  if (event.data.type === 'PING') announce();
  if (event.data.type === 'IMPORT') chrome.runtime.sendMessage({ type: 'IMPORT_HISTORY' });
  if (event.data.type === 'RELOAD') chrome.runtime.sendMessage({ type: 'RELOAD_EXTENSION' });
});
announce();
export {};
