// Builds the extension and copies it into frontend/public/extension so the deployed site can serve the
// latest files (+ files.json with the version) for the dashboard's one-click "Update extension" flow.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const ext = path.join(root, 'extension');
const out = path.join(root, 'frontend', 'public', 'extension');
const run = (script, args = []) => { const r = spawnSync(process.execPath, [script, ...args], { cwd: ext, stdio: 'inherit' }); if (r.status !== 0) process.exit(r.status ?? 1); };

// No tsc here on purpose: the deploy build only installs frontend deps (no @types/chrome). esbuild (shipped with vite) bundles the TypeScript; type-check with `npm run build -w extension`.
run(path.join(ext, 'scripts', 'build-extension.cjs'));
run(path.join(ext, 'scripts', 'copy-assets.cjs'));

fs.rmSync(out, { recursive: true, force: true });
// Only what the extension actually loads (dist also holds tsc leftovers and old zips).
fs.cpSync(path.join(ext, 'dist'), out, { recursive: true, filter: src => { const rel = path.relative(path.join(ext, 'dist'), src).replace(/\\/g, '/'); return rel === '' || rel.startsWith('assets') || ['manifest.json', 'background.js', 'content.js', 'bridge.js', 'history-import.js', 'popup.js', 'popup.html'].includes(rel); } });
const list = (dir, base = '') => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? list(path.join(dir, e.name), `${base}${e.name}/`) : [`${base}${e.name}`]);
const { version } = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
fs.writeFileSync(path.join(out, 'files.json'), JSON.stringify({ version, files: list(out) }));
console.log(`Extension ${version} published to frontend/public/extension`);
