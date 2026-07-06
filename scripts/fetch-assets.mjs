// Downloads the Nano Banana 2 character sheets listed in
// client/assets/characters/manifest.json. Run from CI (this repo's dev
// container cannot reach the Magnific CDN) or any machine with normal egress.
// Skips files that already exist unless --force is passed.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(root, 'client', 'assets', 'characters');
const manifest = JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const force = process.argv.includes('--force');

let ok = 0;
let failed = 0;
for (const entry of manifest.characters) {
  const dest = path.join(dir, entry.file);
  if (existsSync(dest) && !force) {
    console.log(`skip ${entry.file} (exists)`);
    ok++;
    continue;
  }
  try {
    const res = await fetch(entry.url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1000) throw new Error('suspiciously small response');
    writeFileSync(dest, buf);
    console.log(`fetched ${entry.file} (${(buf.length / 1024).toFixed(0)} KB)`);
    ok++;
  } catch (err) {
    console.error(`FAILED ${entry.file}: ${err.message} — URL may have expired; see viewerUrl in manifest.json`);
    failed++;
  }
}
console.log(`${ok} ok, ${failed} failed`);
process.exit(failed > 0 && ok === 0 ? 1 : 0);
