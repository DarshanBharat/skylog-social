const SAMPLE_SIZE = 32;
const MIN_VISIBLE_PIXELS = 24;
const MAX_BLACK_CHANNEL = 72;
const MAX_BLACK_LUMINANCE = 68;
const LIGHT_LUMINANCE = 150;

export function applyReadableLogoForeground(img: HTMLImageElement, className = 'logo-inverted') {
  img.classList.remove(className);

  if (isPureBlackTransparentLogo(img)) {
    img.classList.add(className);
  }
}

function isPureBlackTransparentLogo(img: HTMLImageElement) {
  if (typeof document === 'undefined' || !img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
    return false;
  }

  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  try {
    ctx.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const pixels = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;

    let visible = 0;
    let black = 0;
    let light = 0;
    let luminanceTotal = 0;

    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i + 3];
      if (alpha < 32) continue;

      const red = pixels[i];
      const green = pixels[i + 1];
      const blue = pixels[i + 2];
      const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      visible += 1;
      luminanceTotal += luminance;

      if (red <= MAX_BLACK_CHANNEL && green <= MAX_BLACK_CHANNEL && blue <= MAX_BLACK_CHANNEL && luminance <= MAX_BLACK_LUMINANCE) {
        black += 1;
      }
      if (luminance > LIGHT_LUMINANCE) light += 1;
    }

    if (visible < MIN_VISIBLE_PIXELS) return false;

    const totalPixels = SAMPLE_SIZE * SAMPLE_SIZE;
    const transparentRatio = (totalPixels - visible) / totalPixels;
    const blackRatio = black / visible;
    const lightRatio = light / visible;
    const averageLuminance = luminanceTotal / visible;

    return transparentRatio > 0.18 && blackRatio > 0.72 && lightRatio < 0.08 && averageLuminance < MAX_BLACK_LUMINANCE;
  } catch {
    return false;
  }
}
