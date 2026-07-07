// Produces dist/marvel-open-world.html — the whole game in one double-click
// file for desktop browsers (Microsoft Edge etc.). The JS bundle is inlined
// and every sprite cutout is embedded as a base64 data URI, so it runs from
// file:// with no server and no network.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, 'dist');
mkdirSync(outDir, { recursive: true });

const bundle = await build({
  entryPoints: [path.join(root, 'client', 'src', 'main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  write: false,
  logLevel: 'info',
});
const js = bundle.outputFiles[0].text;

// embed sprites (the real-character cutouts) as data URIs
const spriteDir = path.join(root, 'client', 'assets', 'sprites');
const embedded = {};
if (existsSync(spriteDir)) {
  for (const f of readdirSync(spriteDir).filter((f) => f.endsWith('.png'))) {
    embedded[`assets/sprites/${f}`] =
      'data:image/png;base64,' + readFileSync(path.join(spriteDir, f)).toString('base64');
  }
}
console.log(`embedded ${Object.keys(embedded).length} sprite assets`);

let html = readFileSync(path.join(root, 'client', 'index.html'), 'utf8');
html = html.replace(
  '<script src="js/game.js"></script>',
  `<script>window.__EMBEDDED_ASSETS__=${JSON.stringify(embedded)};</script>\n` +
    `<script>${js.replace(/<\/script>/gi, '<\\/script>')}</script>`
);

const out = path.join(outDir, 'marvel-open-world.html');
writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1024 / 1024).toFixed(1)} MB)`);
