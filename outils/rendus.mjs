// SPDX-License-Identifier: AGPL-3.0-only — © 2026 BridgEnzo
// Régénère rendus/<id>.webp à partir du moteur 3D. Usage : node outils/rendus.mjs [id…]
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const L = 480, H = 400, SUR = 2; // rendu deux fois plus fin, puis réduit
const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await nav.newPage();
await page.setContent('<canvas id="c"></canvas>');
for (const f of ['data/magmatiques', 'data/sedimentaires', 'data/metamorphiques', 'specimen']) await page.addScriptTag({ path: path.join(racine, 'js', f + '.js') });
await page.evaluate(([l, h]) => { const c = document.getElementById('c'); c.width = l; c.height = h; window.s = Specimen.create(c); }, [L * SUR, H * SUR]);
const ids = process.argv.length > 2 ? process.argv.slice(2) : await page.evaluate(() => ROCHES.map((r) => r.id));
fs.mkdirSync(path.join(racine, 'rendus'), { recursive: true });
for (const id of ids) {
  const url = await page.evaluate((i) => { s.load(ROCHES.find((r) => r.id === i)); s.draw({ rot: s.pose }); return s.canvas.toDataURL('image/png'); }, id);
  await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(L, H).webp({ quality: 80, alphaQuality: 80, effort: 5 }).toFile(path.join(racine, 'rendus', id + '.webp'));
  console.log(id);
}
await nav.close();
