// Cuts directional character sprites out of the background-removed asset
// sheets (client/assets/cutouts/<id>.png). Each sheet holds Front / Side /
// Back figures; we find alpha-connected components, keep the person-shaped
// ones, sort left-to-right, and write cropped sprites plus small select-screen
// portraits. Runs in CI after fetch-assets (the authoring container cannot
// reach the CDN) and results are committed back to the repo.
import { PNG } from 'pngjs';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cutoutDir = path.join(root, 'client', 'assets', 'cutouts');
const spriteDir = path.join(root, 'client', 'assets', 'sprites');
mkdirSync(spriteDir, { recursive: true });

const ALPHA_MIN = 40;
const VIEWS = ['front', 'side', 'back'];
const MAX_H = 512;

function components(png) {
  const { width: w, height: h, data } = png;
  const label = new Int32Array(w * h).fill(-1);
  const comps = [];
  const stack = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (label[i] !== -1 || data[i * 4 + 3] < ALPHA_MIN) continue;
      const id = comps.length;
      const comp = { minX: x, maxX: x, minY: y, maxY: y, count: 0 };
      stack.length = 0;
      stack.push(i);
      label[i] = id;
      while (stack.length) {
        const j = stack.pop();
        const jx = j % w;
        const jy = (j / w) | 0;
        comp.count++;
        if (jx < comp.minX) comp.minX = jx;
        if (jx > comp.maxX) comp.maxX = jx;
        if (jy < comp.minY) comp.minY = jy;
        if (jy > comp.maxY) comp.maxY = jy;
        // 8-connected so anti-aliased diagonals stay in one component
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = jx + dx;
            const ny = jy + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const n = ny * w + nx;
            if (label[n] === -1 && data[n * 4 + 3] >= ALPHA_MIN) {
              label[n] = id;
              stack.push(n);
            }
          }
        }
      }
      comps.push(comp);
    }
  }
  return comps;
}

function crop(png, box, pad = 6) {
  const x0 = Math.max(0, box.minX - pad);
  const y0 = Math.max(0, box.minY - pad);
  const x1 = Math.min(png.width - 1, box.maxX + pad);
  const y1 = Math.min(png.height - 1, box.maxY + pad);
  const out = new PNG({ width: x1 - x0 + 1, height: y1 - y0 + 1 });
  PNG.bitblt(png, out, x0, y0, out.width, out.height, 0, 0);
  return out;
}

function downscale(png, maxH) {
  if (png.height <= maxH) return png;
  const s = maxH / png.height;
  const w = Math.max(1, Math.round(png.width * s));
  const out = new PNG({ width: w, height: maxH });
  // box-filter resample
  for (let y = 0; y < maxH; y++) {
    for (let x = 0; x < w; x++) {
      const sx0 = Math.floor(x / s);
      const sx1 = Math.min(png.width - 1, Math.ceil((x + 1) / s) - 1);
      const sy0 = Math.floor(y / s);
      const sy1 = Math.min(png.height - 1, Math.ceil((y + 1) / s) - 1);
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let sy = sy0; sy <= sy1; sy++) {
        for (let sx = sx0; sx <= sx1; sx++) {
          const i = (sy * png.width + sx) * 4;
          const al = png.data[i + 3];
          r += png.data[i] * al;
          g += png.data[i + 1] * al;
          b += png.data[i + 2] * al;
          a += al;
          n++;
        }
      }
      const o = (y * w + x) * 4;
      out.data[o] = a ? r / a : 0;
      out.data[o + 1] = a ? g / a : 0;
      out.data[o + 2] = a ? b / a : 0;
      out.data[o + 3] = n ? a / n : 0;
    }
  }
  return out;
}

let ok = 0;
let fallback = 0;
const files = existsSync(cutoutDir)
  ? readdirSync(cutoutDir).filter((f) => f.endsWith('.png'))
  : [];
if (!files.length) {
  console.log('no cutouts present yet (run fetch-assets first) — nothing to do');
  process.exit(0);
}

for (const file of files) {
  const id = path.basename(file, '.png');
  const png = PNG.sync.read(readFileSync(path.join(cutoutDir, file)));
  const comps = components(png);
  // person-shaped: tall (≥40% of sheet height) and taller than wide
  let persons = comps
    .filter((c) => {
      const cw = c.maxX - c.minX + 1;
      const ch = c.maxY - c.minY + 1;
      return ch >= png.height * 0.4 && ch > cw * 1.1;
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .sort((a, b) => a.minX - b.minX);

  if (persons.length !== 3) {
    // fallback: horizontal thirds so the game never breaks
    fallback++;
    console.warn(`  ${id}: found ${persons.length} person components (${comps.length} total) — using thirds fallback`);
    const third = Math.floor(png.width / 3);
    persons = [0, 1, 2].map((i) => ({
      minX: i * third, maxX: (i + 1) * third - 1, minY: 0, maxY: png.height - 1,
    }));
  } else {
    ok++;
  }

  persons.forEach((box, i) => {
    const sprite = downscale(crop(png, box), MAX_H);
    writeFileSync(
      path.join(spriteDir, `${id}-${VIEWS[i]}.png`),
      PNG.sync.write(sprite)
    );
  });
  console.log(`${id}: 3 sprites written`);
}
console.log(`done — ${ok} segmented cleanly, ${fallback} via thirds fallback`);
