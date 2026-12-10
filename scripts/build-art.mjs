#!/usr/bin/env node
/**
 * Turns 1024px art originals into the sizes the game draws at.
 *
 *   node scripts/build-art.mjs [path/to/originals] [--clean]   (default: ./art-src)
 *
 * The originals are not in git and never ship in the app: only the resized
 * files under assets/art are bundled. Each image is cleaned (optional edge
 * background removal when corners are opaque, plus faint leftover alpha haze
 * removed), trimmed to its artwork, scaled to its size in points and written
 * at @2x and @3x. The script then rebuilds src/art/manifest.ts from every
 * image present in assets/art.
 *
 * Without --clean, new or updated originals in art-src are merged into the
 * existing assets/art folder so expansions can add art without needing every
 * historical original on disk.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const cleanMode = args.includes('--clean');
const srcArg = args.find((a) => !a.startsWith('--'));
const srcDir = path.resolve(srcArg ?? path.join(root, 'art-src'));
const outDir = path.join(root, 'assets', 'art');
const manifestPath = path.join(root, 'src', 'art', 'manifest.ts');
const DENSITIES = [2, 3];
/** Alpha at or below this is leftover haze from background removal, not artwork. */
const ALPHA_FLOOR = 12;

/**
 * mode "canvas": the 1024px canvas maps to `points` wide, then the image is trimmed.
 * mode "fit":    the trimmed artwork is fitted inside a `points` square (or `box` maxW/maxH).
 * mode "band":   a full-width strip; trimmed top and bottom only, scaled to `points` high.
 */
const GROUPS = [
  { dir: 'shops', mode: 'canvas', points: 264 },
  { dir: 'landmarks', mode: 'canvas', points: 264 },
  { dir: 'signs', mode: 'canvas', points: 64 },
  { dir: 'customers', mode: 'canvas', points: 72 },
  { dir: 'goods', mode: 'fit', points: 48 },
  {
    dir: 'ui',
    mode: 'fit',
    points: 48,
    overrides: {
      ui_ready_bubble: 72,
      ui_pantry: 44,
      ui_panel: 160,
      ui_order_card: 160,
      ui_button_primary: 160,
      ui_button_secondary: 160,
    },
  },
  { dir: 'backgrounds', mode: 'band', points: 0, overrides: { bg_sky: 300, bg_rooftops: 120, bg_street: 106 } },
];

/**
 * If an original has opaque flat corners (e.g. solid white or chroma backdrop),
 * flood-fill from the border to turn the outer background cleanly transparent
 * without eating interior highlights of the artwork.
 */
function stripBorderBackground(data, width, height) {
  const corners = [
    0,
    width - 1,
    (height - 1) * width,
    (height - 1) * width + (width - 1),
  ];
  let opaqueCorners = 0;
  let br = 0,
    bg = 0,
    bb = 0;
  for (const idx of corners) {
    const o = idx * 4;
    if (data[o + 3] > 240) {
      opaqueCorners++;
      br += data[o];
      bg += data[o + 1];
      bb += data[o + 2];
    }
  }
  if (opaqueCorners < 3) return;
  br = Math.round(br / opaqueCorners);
  bg = Math.round(bg / opaqueCorners);
  bb = Math.round(bb / opaqueCorners);

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isBg = (p) => {
    const o = p * 4;
    if (data[o + 3] <= ALPHA_FLOOR) return true;
    const dr = Math.abs(data[o] - br);
    const dg = Math.abs(data[o + 1] - bg);
    const db = Math.abs(data[o + 2] - bb);
    // Euclidean-ish tolerance for slightly shaded studio white / solid chroma backgrounds.
    return dr + dg + db <= 78 && Math.max(dr, dg, db) <= 36;
  };

  const push = (x, y) => {
    const p = y * width + x;
    if (visited[p] || !isBg(p)) return;
    visited[p] = 1;
    queue[tail++] = p;
  };

  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    data[p * 4 + 3] = 0;
    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) push(x - 1, y);
    if (x + 1 < width) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y + 1 < height) push(x, y + 1);
  }

  // Soft 1px fringe cleanup on pixels directly touching removed background.
  const fringe = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (visited[p]) continue;
      if (visited[p - 1] || visited[p + 1] || visited[p - width] || visited[p + width]) {
        const o = p * 4;
        const dist = Math.abs(data[o] - br) + Math.abs(data[o + 1] - bg) + Math.abs(data[o + 2] - bb);
        if (dist <= 135) fringe.push([o, dist]);
      }
    }
  }
  for (const [o, dist] of fringe) {
    data[o + 3] = dist <= 95 ? 0 : Math.round(((dist - 95) / 40) * data[o + 3]);
  }
}

/** Normalized target heights (in points) so newly generated sprites match v1 street proportions. */
function targetBoxFor(groupDir, name) {
  if (groupDir === 'shops') {
    if (name.endsWith('_l1')) return { maxW: 196, maxH: 186 };
    if (name.endsWith('_l2')) return { maxW: 218, maxH: 236 };
    if (name.endsWith('_l3')) return { maxW: 218, maxH: 248 };
  }
  if (groupDir === 'landmarks') return { maxW: 232, maxH: 236 };
  if (groupDir === 'signs') return { maxW: 50, maxH: 60 };
  if (groupDir === 'customers') return { maxW: 46, maxH: 62 };
  return null;
}

async function loadClean(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  stripBorderBackground(data, width, height);
  let x0 = width,
    y0 = height,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4 + 3;
      if (data[i] <= ALPHA_FLOOR) {
        data[i] = 0;
      } else {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) throw new Error(`${file} is fully transparent`);
  return { data, width, height, box: { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 } };
}

async function build() {
  if (!existsSync(srcDir)) {
    console.error(`No originals at ${srcDir}. Place 1024px PNGs there, or pass a path.`);
    process.exit(1);
  }
  if (cleanMode) rmSync(outDir, { recursive: true, force: true });

  const manifest = {};
  let builtCount = 0;
  let bytes = 0;

  for (const group of GROUPS) {
    const dir = path.join(srcDir, group.dir);
    const dest = path.join(outDir, group.dir);
    mkdirSync(dest, { recursive: true });
    manifest[group.dir] = {};

    if (existsSync(dir)) {
      for (const file of readdirSync(dir)
        .filter((f) => f.endsWith('.png'))
        .sort()) {
        const name = path.basename(file, '.png');
        const points = group.overrides?.[name] ?? group.points;
        const img = await loadClean(path.join(dir, file));
        let box = img.box;
        let scale; // points per source pixel
        const normalized = targetBoxFor(group.dir, name);
        if (normalized) {
          scale = Math.min(normalized.maxW / box.width, normalized.maxH / box.height);
        } else if (group.mode === 'canvas') {
          scale = points / img.width;
        } else if (group.mode === 'fit') {
          scale = points / Math.max(box.width, box.height);
        } else {
          box = { left: 0, top: box.top, width: img.width, height: box.height };
          scale = points / box.height;
        }
        const w = Math.max(1, Math.round(box.width * scale));
        const h = Math.max(1, Math.round(box.height * scale));
        for (const d of DENSITIES) {
          const out = path.join(dest, `${name}@${d}x.png`);
          const info = await sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } })
            .extract(box)
            .resize(w * d, h * d, { kernel: 'lanczos3', fit: 'fill' })
            .png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 })
            .toFile(out);
          bytes += info.size;
        }
        builtCount++;
      }
    } else if (cleanMode) {
      throw new Error(`Missing folder ${dir}`);
    }

    // Build manifest entries from every @2x image present in assets/art/<group>.
    for (const file of readdirSync(dest)
      .filter((f) => f.endsWith('@2x.png'))
      .sort()) {
      const name = file.slice(0, -'@2x.png'.length);
      const meta = await sharp(path.join(dest, file)).metadata();
      manifest[group.dir][name] = { w: Math.round((meta.width ?? 2) / 2), h: Math.round((meta.height ?? 2) / 2) };
    }
  }

  const lines = [
    '// Generated by scripts/build-art.mjs. Do not edit by hand.',
    '// Sizes are in points. Each image ships at @2x and @3x.',
    '',
    'export type Art = { source: number; w: number; h: number };',
    '',
  ];
  for (const [dir, items] of Object.entries(manifest)) {
    lines.push(`export const ${dir} = {`);
    for (const [name, { w, h }] of Object.entries(items)) {
      lines.push(`  ${name}: { source: require('../../assets/art/${dir}/${name}.png'), w: ${w}, h: ${h} },`);
    }
    lines.push('} satisfies Record<string, Art>;', '');
  }
  mkdirSync(path.dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, lines.join('\n'));

  if (existsSync(path.join(srcDir, 'store', 'app_icon.png'))) {
    await buildStoreImages();
  }
  const total = Object.values(manifest).reduce((n, g) => n + Object.keys(g).length, 0);
  console.log(
    `Built ${builtCount} new images (${total} total in manifest) at ${DENSITIES.map((d) => `@${d}x`).join(' and ')}: ${(bytes / 1024 / 1024).toFixed(2)} MB written`,
  );
}

/**
 * App icon and splash, which the build tools read from assets/images. The
 * stores require a 1024px icon; it is build input, not part of the JS bundle.
 */
async function buildStoreImages() {
  const icon = path.join(srcDir, 'store', 'app_icon.png');
  const images = path.join(root, 'assets', 'images');
  mkdirSync(images, { recursive: true });
  await sharp(icon).removeAlpha().png({ compressionLevel: 9 }).toFile(path.join(images, 'icon.png'));
  // Android crops adaptive icons to a shape, so the artwork sits in the middle two thirds.
  const inset = await sharp(icon).resize(676, 676).png().toBuffer();
  await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: inset, gravity: 'centre' }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(images, 'android-icon-foreground.png'));
  // Splash: the icon with rounded corners, centred on a plain colour.
  const size = 480;
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * 0.22}"/></svg>`);
  await sharp(icon)
    .resize(size, size)
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(images, 'splash-icon.png'));
}

build().catch((e) => {
  console.error(e);
  process.exit(1);
});
