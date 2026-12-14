// Runs only on the DSA Tracker dashboard. Lets the page see the installed version and ask the extension to reload after an update.
const announce = () => window.postMessage({ source: 'dsa-tracker-extension', type: 'PONG', version: chrome.runtime.getManifest().version }, location.origin);
window.addEventListener('message', event => {
  if (event.source !== window || event.data?.source !== 'dsa-tracker-page') return;
  if (event.data.type === 'PING') announce();
  if (event.data.type === 'RELOAD') chrome.runtime.sendMessage({ type: 'RELOAD_EXTENSION' });
});
announce();
export {};
