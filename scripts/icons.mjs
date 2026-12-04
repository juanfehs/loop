// Genera los íconos PNG desde los SVG (npm run icons).
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const icon = readFileSync('public/icons/icon.svg');
const mask = readFileSync('public/icons/maskable.svg');
const out = [
  [icon, 192, 'icon-192.png'],
  [icon, 512, 'icon-512.png'],
  [mask, 512, 'maskable-512.png'],
  [mask, 180, 'apple-touch-icon-180.png'],
];
for (const [svg, size, name] of out) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(`public/icons/${name}`);
  console.log('ok', name);
}
