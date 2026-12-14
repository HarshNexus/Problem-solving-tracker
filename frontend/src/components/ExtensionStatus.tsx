import { useEffect, useState } from 'react';

type Latest = { version: string; files: string[] };
type DirHandle = FileSystemDirectoryHandle;
const DISMISS_KEY = 'dsa_ext_update_dismissed';
const newer = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

// Writes the new extension files into the folder the user picked, then asks the extension to reload itself.
async function installUpdate(latest: Latest) {
  const pick = (window as unknown as { showDirectoryPicker?: (o: { mode: string }) => Promise<DirHandle> }).showDirectoryPicker;
  if (!pick) throw new Error('This browser blocks folder access. In Brave open brave://flags/#file-system-access-api and enable it, or update from GitHub.');
  const root = await pick({ mode: 'readwrite' });
  try { await root.getFileHandle('manifest.json'); } catch { throw new Error('Pick the folder you loaded as the extension (the one containing manifest.json).'); }
  for (const file of [...latest.files].sort((a, b) => Number(a === 'manifest.json') - Number(b === 'manifest.json'))) {
    const response = await fetch(`/extension/${file}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Could not download ${file}`);
    const parts = file.split('/'), name = parts.pop()!;
    let dir = root;
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
    const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
    await writable.write(await response.blob());
    await writable.close();
  }
  window.postMessage({ source: 'dsa-tracker-page', type: 'RELOAD' }, location.origin);
}

export default function ExtensionStatus() {
  const [installed, setInstalled] = useState<string | null>(null);
  const [latest, setLatest] = useState<Latest | null>(null);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY));
  const [busy, setBusy] = useState(false), [error, setError] = useState('');

  useEffect(() => {
    const onMessage = (event: MessageEvent) => { if (event.source === window && event.data?.source === 'dsa-tracker-extension') setInstalled(event.data.version); };
    window.addEventListener('message', onMessage);
    window.postMessage({ source: 'dsa-tracker-page', type: 'PING' }, location.origin);
    fetch('/extension/files.json', { cache: 'no-store' }).then(r => r.json()).then(setLatest).catch(() => {});
    return () => window.removeEventListener('message', onMessage);
  }, []);

  async function update() {
    if (!latest) return;
    setBusy(true); setError('');
    try {
      await installUpdate(latest);
      setTimeout(() => window.postMessage({ source: 'dsa-tracker-page', type: 'PING' }, location.origin), 2500);
    } catch (e) { if ((e as Error).name !== 'AbortError') setError((e as Error).message); } finally { setBusy(false); }
  }

  if (!installed) return <p className="muted ext-status">Extension not detected. <a href="https://github.com/HarshNexus/leetmvp" target="_blank" rel="noreferrer">Get the DSA Tracker extension</a></p>;
  const outdated = latest && newer(latest.version, installed);
  if (!outdated || dismissed === latest.version) return <p className="muted ext-status">Extension v{installed} connected ✓</p>;
  return <div className="ext-update" role="status">
    <span><strong>New extension version {latest.version} available</strong> (you have v{installed}). Update now?</span>
    <span className="ext-update-actions">
      <button disabled={busy} onClick={() => void update()}>{busy ? 'Updating…' : 'Update now'}</button>
      <button className="link-button" disabled={busy} onClick={() => { localStorage.setItem(DISMISS_KEY, latest.version); setDismissed(latest.version); }}>Later</button>
    </span>
    {error && <span className="error">{error}</span>}
  </div>;
}
