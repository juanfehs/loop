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

// Pantallas de arranque de iOS (sin destello blanco al abrir): fondo de la app + logo centrado.
const startups = [
  [1206, 2622, 'startup-1206x2622.png'], // iPhone 17 Pro (402×874 @3x)
  [1320, 2868, 'startup-1320x2868.png'], // iPhone 17 Pro Max (440×956 @3x)
];
for (const [w, h, name] of startups) {
  const logo = await sharp(icon, { density: 600 }).resize(330, 330).png().toBuffer();
  await sharp({ create: { width: w, height: h, channels: 4, background: '#07090F' } })
    .composite([{ input: logo, left: Math.round((w - 330) / 2), top: Math.round((h - 330) / 2) }])
    .png({ compressionLevel: 9 })
    .toFile(`public/icons/${name}`);
  console.log('ok', name);
}
