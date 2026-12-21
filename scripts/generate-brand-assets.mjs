import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = await readFile(path.join(root, 'static/brand/skylog-logo-straight.png'));
const browser = await chromium.launch({ headless: true });

try {
  const page = await browser.newPage();
  const assets = await page.evaluate(async (sourceUrl) => {
    const logo = new Image();
    logo.src = sourceUrl;
    await logo.decode();

    const sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = logo.width;
    sourceCanvas.height = logo.height;
    const sourceContext = sourceCanvas.getContext('2d');
    sourceContext.drawImage(logo, 0, 0);
    const pixels = sourceContext.getImageData(0, 0, logo.width, logo.height).data;

    function bounds(left = 0, right = logo.width) {
      let x1 = right;
      let y1 = logo.height;
      let x2 = left;
      let y2 = 0;
      for (let y = 0; y < logo.height; y++) {
        for (let x = left; x < right; x++) {
          if (pixels[(y * logo.width + x) * 4 + 3] <= 32) continue;
          x1 = Math.min(x1, x);
          y1 = Math.min(y1, y);
          x2 = Math.max(x2, x);
          y2 = Math.max(y2, y);
        }
      }
      return [x1, y1, x2 - x1 + 1, y2 - y1 + 1];
    }

    // Keep the complete wordmark in every icon, as requested for the brand.
    const fullBounds = bounds();

    function render(width, height, crop, padding) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      context.fillStyle = '#f2f2f4';
      context.fillRect(0, 0, width, height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      const scale = Math.min((width - padding * 2) / crop[2], (height - padding * 2) / crop[3]);
      const drawWidth = crop[2] * scale;
      const drawHeight = crop[3] * scale;
      context.drawImage(logo, ...crop, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
      return canvas.toDataURL('image/png').split(',')[1];
    }

    const result = {};
    for (const size of [16, 32, 48, 180, 192, 512]) {
      result[`icon-${size}`] = render(size, size, fullBounds, Math.max(1, Math.round(size * 0.05)));
    }
    result.maskable = render(512, 512, fullBounds, 64);
    result.social = render(1200, 630, fullBounds, 96);
    result.square = render(1200, 1200, fullBounds, 72);
    return result;
  }, `data:image/png;base64,${source.toString('base64')}`);

  const iconsDirectory = path.join(root, 'static/icons');
  await mkdir(iconsDirectory, { recursive: true });
  for (const size of [16, 32, 180, 192, 512]) {
    await writeFile(path.join(iconsDirectory, `icon-${size}.png`), Buffer.from(assets[`icon-${size}`], 'base64'));
  }
  await writeFile(path.join(iconsDirectory, 'maskable-512.png'), Buffer.from(assets.maskable, 'base64'));
  await writeFile(path.join(root, 'static/apple-touch-icon.png'), Buffer.from(assets['icon-180'], 'base64'));
  await writeFile(path.join(root, 'static/brand/skylog-social-preview-v1.png'), Buffer.from(assets.social, 'base64'));
  await writeFile(path.join(root, 'static/brand/skylog-logo-square.png'), Buffer.from(assets.square, 'base64'));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><image width="512" height="512" href="data:image/png;base64,${assets['icon-512']}"/></svg>\n`;
  for (const target of ['static/favicon.svg', 'static/icons/icon.svg', 'src/lib/assets/favicon.svg']) {
    await writeFile(path.join(root, target), svg);
  }

  // PNG-backed ICO entries cover browsers that request /favicon.ico directly.
  const sizes = [16, 32, 48];
  const images = sizes.map((size) => Buffer.from(assets[`icon-${size}`], 'base64'));
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, index) => {
    const entry = 6 + index * 16;
    header[entry] = size;
    header[entry + 1] = size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(images[index].length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += images[index].length;
  });
  await writeFile(path.join(root, 'static/favicon.ico'), Buffer.concat([header, ...images]));
  console.log('Generated Skylog favicon, app icons, and 1200x630 social preview from the existing logo.');
} finally {
  await browser.close();
}
