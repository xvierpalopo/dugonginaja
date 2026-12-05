// One-off generator for the PWA icons (public/icon-192.png, icon-512.png, icon-maskable-512.png).
// Run manually after changing public/logo.jpeg:   node scripts/generate-pwa-icons.mjs
// Needs `sharp`, which ships with Next.js; it is intentionally not part of the build.
import path from 'node:path';
import sharp from 'sharp';

const publicDir = path.join(process.cwd(), 'public');
const logoPath = path.join(publicDir, 'logo.jpeg');

const LOGO_SIZE = 512;
// logo.jpeg is a navy rounded square on a white canvas; measured corner radius is ~112px.
const LOGO_CORNER_RADIUS = 112;
const NAVY = { r: 10, g: 33, b: 49 }; // sampled from the logo background (#0A2131)
// Maskable icons are cropped to a circle of 80% diameter. Scaling the whole logo to 80% puts the
// midpoint of each logo edge exactly on that circle, so nothing recognisable is ever cut off.
const MASKABLE_CONTENT_RATIO = 0.8;

// Knock the white corners out: the logo keeps its own rounded shape on a transparent background.
const cornerMask = Buffer.from(
  `<svg width="${LOGO_SIZE}" height="${LOGO_SIZE}" xmlns="http://www.w3.org/2000/svg">` +
    // 1px inset so no white anti-aliasing fringe from the JPEG survives at the edge
    `<rect x="1" y="1" width="${LOGO_SIZE - 2}" height="${LOGO_SIZE - 2}" rx="${LOGO_CORNER_RADIUS - 1}" fill="#fff"/></svg>`
);

const roundedLogo = await sharp(logoPath)
  .resize(LOGO_SIZE, LOGO_SIZE)
  .ensureAlpha()
  .composite([{ input: cornerMask, blend: 'dest-in' }])
  .png()
  .toBuffer();

// "any": transparent rounded corners, full size.
await sharp(roundedLogo).toFile(path.join(publicDir, 'icon-512.png'));
await sharp(roundedLogo).resize(192, 192, { kernel: 'lanczos3' }).toFile(path.join(publicDir, 'icon-192.png'));

// "maskable": full-bleed navy square (the OS applies its own mask) with the logo inside the safe zone.
const contentSize = Math.round(LOGO_SIZE * MASKABLE_CONTENT_RATIO);
const inset = Math.round((LOGO_SIZE - contentSize) / 2);
const insetLogo = await sharp(roundedLogo).resize(contentSize, contentSize, { kernel: 'lanczos3' }).toBuffer();
await sharp({
  create: { width: LOGO_SIZE, height: LOGO_SIZE, channels: 3, background: NAVY },
})
  .composite([{ input: insetLogo, left: inset, top: inset }])
  .removeAlpha() // maskable icons must be fully opaque
  .png()
  .toFile(path.join(publicDir, 'icon-maskable-512.png'));

console.log('[generate-pwa-icons] wrote icon-192.png, icon-512.png, icon-maskable-512.png to public/');
