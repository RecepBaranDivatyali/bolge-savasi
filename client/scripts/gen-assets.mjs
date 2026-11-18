import fs from 'node:fs';
import sharp from 'sharp';

const GRID_MARK = `
  <rect x="0" y="0" width="10.5" height="10.5" rx="2.2" fill="#f2b33d"/>
  <rect x="12.75" y="0" width="10.5" height="10.5" rx="2.2" fill="#f2b33d"/>
  <rect x="25.5" y="0" width="10.5" height="10.5" rx="2.2" fill="#f2b33d" opacity="0.42"/>
  <rect x="0" y="12.75" width="10.5" height="10.5" rx="2.2" fill="#f2b33d"/>
  <path d="M15 12.75h8.25L12.75 23.25V15a2.25 2.25 0 0 1 2.25-2.25z" fill="#f2b33d"/>
  <path d="M23.25 12.75V21a2.25 2.25 0 0 1-2.25 2.25h-8.25z" fill="#4c8dff"/>
  <rect x="25.5" y="12.75" width="10.5" height="10.5" rx="2.2" fill="#4c8dff"/>
  <rect x="0" y="25.5" width="10.5" height="10.5" rx="2.2" fill="#4c8dff" opacity="0.42"/>
  <rect x="12.75" y="25.5" width="10.5" height="10.5" rx="2.2" fill="#4c8dff"/>
  <rect x="25.5" y="25.5" width="10.5" height="10.5" rx="2.2" fill="#4c8dff"/>
`;

const iconSvg = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
    <rect width="1024" height="1024" fill="#0e1116"/>
    <g transform="translate(148 148) scale(20.222)">${GRID_MARK}</g>
  </svg>`,
);

const fgSvg = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
    <g transform="translate(220 220) scale(16.222)">${GRID_MARK}</g>
  </svg>`,
);

const maskableSvg = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
    <rect width="1024" height="1024" fill="#0e1116"/>
    <g transform="translate(220 220) scale(16.222)">${GRID_MARK}</g>
  </svg>`,
);

const bgSvg = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
    <rect width="1024" height="1024" fill="#0e1116"/>
  </svg>`,
);

const splashSvg = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2732 2732">
    <rect width="2732" height="2732" fill="#0e1116"/>
    <g transform="translate(1066 1066) scale(16.666)">${GRID_MARK}</g>
  </svg>`,
);

fs.mkdirSync('assets', { recursive: true });
fs.mkdirSync('public/icons', { recursive: true });

await sharp(iconSvg).resize(1024, 1024).png().toFile('assets/icon-only.png');
await sharp(fgSvg).resize(1024, 1024).png().toFile('assets/icon-foreground.png');
await sharp(bgSvg).resize(1024, 1024).png().toFile('assets/icon-background.png');
await sharp(splashSvg).resize(2732, 2732).png().toFile('assets/splash.png');
await sharp(splashSvg).resize(2732, 2732).png().toFile('assets/splash-dark.png');

await sharp(iconSvg).resize(180, 180).png().toFile('public/icons/icon-180.png');
await sharp(iconSvg).resize(192, 192).png().toFile('public/icons/icon-192.png');
await sharp(iconSvg).resize(512, 512).png().toFile('public/icons/icon-512.png');
await sharp(maskableSvg).resize(512, 512).png().toFile('public/icons/icon-maskable-512.png');

console.log('✓ Tüm Web/PWA, Android ve iOS PNG ikonları ve açılış ekranları üretildi.');
