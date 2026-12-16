// Makes the small copies of the canvas tile images (public/images/work/grid) and the
// list of them the app reads (src/fixture/gridImages.json).
//
//   npm run images:grid
//
// Run it after adding a work or changing its tile art. An image with no small copy
// still works: the tile just loads the original.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const OUT_DIR = '/images/work/grid';
const LIST = path.join(ROOT, 'src/fixture/gridImages.json');
/** 560: phones and 1x desktops. 800: 2x laptops. 1120: large 2x desktops, slight zoom. */
const WIDTHS = [560, 800, 1120];

const fixture = await fs.readFile(path.join(ROOT, 'src/fixture/Work.fixture.tsx'), 'utf8');
const sources = new Set();
for (const work of fixture.split(/\n\s{4}name: /).slice(1)) {
  // The tile shows `layers` if there are any, else `thumbnail`, else `image`.
  // (`thumbnail` is wanted either way: it gates loading and is the focus hero.)
  const main = /\n\s{4}thumbnail: '([^']+)'/.exec(work) ?? /\n\s{4}image: '([^']+)'/.exec(work);
  if (main) sources.add(main[1]);
  const layers = /\n\s{4}layers: \[([\s\S]*?)\n\s{4}\]/.exec(work);
  for (const layer of layers?.[1].matchAll(/src: '([^']+)'/g) ?? []) sources.add(layer[1]);
}

await fs.rm(path.join(PUBLIC, OUT_DIR), { recursive: true, force: true });
await fs.mkdir(path.join(PUBLIC, OUT_DIR), { recursive: true });

const list = {};
for (const src of [...sources].sort()) {
  if (!/^\/images\/.*\.(webp|png|jpe?g)$/.test(src)) continue;
  const file = path.join(PUBLIC, src);
  const [{ width }, { size }] = await Promise.all([sharp(file).metadata(), fs.stat(file)]);
  const made = [];
  for (const w of WIDTHS) {
    // Not worth a copy when the original is hardly bigger
    if (w > width * 0.8) continue;
    const out = `${OUT_DIR}/${path.parse(src).name}-${w}.webp`;
    await sharp(file)
      .resize({ width: w })
      .webp({ quality: 84, alphaQuality: 90, effort: 6, smartSubsample: true })
      .toFile(path.join(PUBLIC, out));
    made.push(w);
  }
  if (made.length) list[src] = made;
  const kb = await Promise.all(
    made.map(async (w) => (await fs.stat(path.join(PUBLIC, `${OUT_DIR}/${path.parse(src).name}-${w}.webp`))).size)
  );
  console.log(src, `${width}px ${Math.round(size / 1024)}KB ->`, made.map((w, i) => `${w}: ${Math.round(kb[i] / 1024)}KB`).join(', '));
}
await fs.writeFile(LIST, `${JSON.stringify(list, null, 2)}\n`);
