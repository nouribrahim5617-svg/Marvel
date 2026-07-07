// Downloads the Nano Banana 2 character sheets listed in
// client/assets/characters/manifest.json. Run from CI (this repo's dev
// container cannot reach the Magnific CDN) or any machine with normal egress.
// Skips files that already exist unless --force is passed.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { mkdirSync } from 'node:fs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(root, 'client', 'assets', 'characters');
const cutoutDir = path.join(root, 'client', 'assets', 'cutouts');
mkdirSync(cutoutDir, { recursive: true });
const manifest = JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const force = process.argv.includes('--force');

let ok = 0;
let failed = 0;

async function grab(dest, url, label) {
  if (existsSync(dest) && !force) {
    console.log(`skip ${label} (exists)`);
    ok++;
    return;
  }
  if (!url) return; // entry not generated yet
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1000) throw new Error('suspiciously small response');
    writeFileSync(dest, buf);
    console.log(`fetched ${label} (${(buf.length / 1024).toFixed(0)} KB)`);
    ok++;
  } catch (err) {
    console.error(`FAILED ${label}: ${err.message} — URL may have expired; see viewerUrl in manifest.json`);
    failed++;
  }
}

const entries = [...manifest.characters, ...(manifest.villains || [])];
for (const entry of entries) {
  await grab(path.join(dir, entry.file), entry.url, entry.file);
  await grab(path.join(cutoutDir, `${entry.id}.png`), entry.cutoutUrl, `${entry.id}.png (cutout)`);
}
console.log(`${ok} ok, ${failed} failed`);
process.exit(failed > 0 && ok === 0 ? 1 : 0);
