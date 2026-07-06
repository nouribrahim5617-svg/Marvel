// Bundles the client with esbuild and stages the playable web build into
// dist/www and the Android app's asset directory. Character sheet images are
// copied when present (the fetch-assets CI job commits them); the game falls
// back to procedural portraits when they are missing.
import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.join(root, 'dist', 'www');
const androidAssets = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'www');

rmSync(dist, { recursive: true, force: true });
mkdirSync(path.join(dist, 'js'), { recursive: true });

await build({
  entryPoints: [path.join(root, 'client', 'src', 'main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  outfile: path.join(dist, 'js', 'game.js'),
  logLevel: 'info',
});

cpSync(path.join(root, 'client', 'index.html'), path.join(dist, 'index.html'));

const assetsSrc = path.join(root, 'client', 'assets');
if (existsSync(assetsSrc)) {
  cpSync(assetsSrc, path.join(dist, 'assets'), { recursive: true });
}

rmSync(androidAssets, { recursive: true, force: true });
mkdirSync(path.dirname(androidAssets), { recursive: true });
cpSync(dist, androidAssets, { recursive: true });

console.log('Build staged to dist/www and android/app/src/main/assets/www');
