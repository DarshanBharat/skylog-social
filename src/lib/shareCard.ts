type ShareStatus = 'playing' | 'completed' | 'dropped' | 'backlog' | 'wishlist';

interface BaseShareInput {
  gameTitle: string;
  review?: string | null;
  coverUrl?: string | null;
  authorHandle?: string | null;
  platform?: string | null;
  difficulty?: string | null;
  rating?: number | null;
  hoursPlayed?: number | null;
  recommended?: boolean | null;
  mood?: string | null;
  startDateLabel?: string | null;
  endDateLabel?: string | null;
  subtitle?: string | null;
  dateLabel?: string | null;
  status?: ShareStatus;
}

function truncateText(value: string | null | undefined, maxLength: number) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(0, maxLength - 3)).trimEnd()}...`;
}

function formatStatus(status?: ShareStatus) {
  return {
    playing: 'Playing',
    completed: 'Completed',
    dropped: 'Dropped',
    backlog: 'Backlog',
    wishlist: 'Wishlist'
  }[status || 'completed'];
}

function formatHours(hoursPlayed?: number | null) {
  if (!hoursPlayed) return '-';
  return `${hoursPlayed} hrs`;
}

function formatDateLabel(value?: string | null) {
  if (!value) return '-';
  try {
    return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
  } catch {
    return value;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function withCardCanvas(width = 1200, height = 630) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get 2d context');
  return { canvas, ctx, width, height };
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  weight: string,
  family: string
) {
  for (let size = maxSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
  }
  return minSize;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
      continue;
    }

    lines.push(current);
    current = word;

    if (lines.length === maxLines - 1) {
      break;
    }
  }

  const consumedWordCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const remaining = [current, ...words.slice(consumedWordCount + (current ? current.split(/\s+/).length : 0))].filter(Boolean).join(' ');
  if (remaining && lines.length < maxLines) {
    lines.push(remaining);
  }

  return lines
    .slice(0, maxLines)
    .map((line, index, arr) => (index === arr.length - 1 ? truncateText(line, 120) : line));
}

async function loadImage(src: string) {
  return await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to convert canvas to blob'));
        return;
      }
      if (blob.size < 1900000) {
        resolve(blob);
      } else {
        canvas.toBlob((jpegBlob) => {
          if (jpegBlob) resolve(jpegBlob);
          else resolve(blob);
        }, 'image/jpeg', 0.90);
      }
    }, 'image/png');
  });
}

export async function createShareCardBlob(input: BaseShareInput): Promise<Blob> {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get 2d context');
  ctx.scale(2, 2);

  const sidebarWidth = 300;
  const mainWidth = width - sidebarWidth;
  const heroWidth = 472;
  const contentWidth = mainWidth - heroWidth;
  const inter = 'Inter, Arial, sans-serif';
  const serif = 'Merriweather, Georgia, serif';

  ctx.fillStyle = '#07080d';
  ctx.fillRect(0, 0, width, height);

  const glowLeft = ctx.createRadialGradient(0, 0, 0, 0, 0, 520);
  glowLeft.addColorStop(0, 'rgba(52, 211, 153, 0.16)');
  glowLeft.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, width, height);

  const glowRight = ctx.createRadialGradient(1020, 60, 0, 1020, 60, 450);
  glowRight.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
  glowRight.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, width, height);

  drawRoundedRect(ctx, 0, 0, width, height, 24);
  ctx.save();
  ctx.clip();

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, heroWidth, height);

  if (input.coverUrl) {
    try {
      const cover = await loadImage(input.coverUrl);
      const imgAspect = cover.width / cover.height;
      const panelAspect = heroWidth / height;
      let drawW = heroWidth;
      let drawH = height;
      let drawX = 0;
      let drawY = 0;

      if (imgAspect > panelAspect) {
        drawW = height * imgAspect;
        drawX = (heroWidth - drawW) / 2;
      } else {
        drawH = heroWidth / imgAspect;
        drawY = (height - drawH) / 2;
      }

      ctx.globalAlpha = 1.0;
      ctx.drawImage(cover, drawX, drawY, drawW, drawH);
      ctx.globalAlpha = 1;
    } catch {
      const fallback = ctx.createLinearGradient(0, 0, heroWidth, height);
      fallback.addColorStop(0, 'rgba(52, 211, 153, 0.75)');
      fallback.addColorStop(1, 'rgba(12, 18, 32, 0.92)');
      ctx.fillStyle = fallback;
      ctx.fillRect(0, 0, heroWidth, height);
    }
  }


  ctx.strokeStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(heroWidth + 0.5, 0);
  ctx.lineTo(heroWidth + 0.5, height);
  ctx.moveTo(mainWidth + 0.5, 0);
  ctx.lineTo(mainWidth + 0.5, height);
  ctx.stroke();

  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 1;
  const corners = [
    [24, 24, 1, 1],
    [heroWidth - 24, 24, -1, 1],
    [24, height - 24, 1, -1],
    [heroWidth - 24, height - 24, -1, -1]
  ] as const;
  for (const [x, y, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x, y + dy * 8);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * 8, y);
    ctx.stroke();
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.globalAlpha = 0.2;
  for (let x = heroWidth; x < mainWidth; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 32) {
    ctx.beginPath();
    ctx.moveTo(heroWidth, y + 0.5);
    ctx.lineTo(mainWidth, y + 0.5);
    ctx.stroke();
  }
  ctx.restore();

  const contentX = heroWidth + 40;
  ctx.fillStyle = '#34d399';
  ctx.font = `800 12px ${inter}`;
  ctx.fillText('SKYLOG // GAME ENTRY', contentX, 40);
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.3)';
  ctx.beginPath();
  ctx.moveTo(contentX + 230, 36);
  ctx.lineTo(mainWidth - 40, 36);
  ctx.stroke();

  const title = truncateText(input.gameTitle, 54).toUpperCase();
  const titleMaxWidth = contentWidth - 80;
  const titleSize = fitText(ctx, title, titleMaxWidth, 74, 42, '900', inter);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 ${titleSize}px ${inter}`;
  const titleLines = wrapLines(ctx, title, titleMaxWidth, 2);
  let currentY = 100;
  for (const line of titleLines) {
    ctx.fillText(line, contentX, currentY);
    currentY += titleSize * 1.05;
  }

  currentY += 12;
  const subtitleY = currentY;

  const subtitle = truncateText(
    input.subtitle || [input.platform, input.difficulty].filter(Boolean).join(' / ') || 'Game Review',
    42
  );
  ctx.fillStyle = '#94a3b8';
  ctx.font = `300 22px ${serif}`;
  ctx.fillRect(contentX, subtitleY - 14, 8, 8);
  ctx.fillText(subtitle, contentX + 24, subtitleY);

  currentY += 24;
  const dividerY = currentY;
  ctx.strokeStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(contentX, dividerY);
  ctx.lineTo(mainWidth - 40, dividerY);
  ctx.stroke();

  const quote = truncateText(input.review || '', 300);
  const quoteWidth = contentWidth - 120;
  const quoteStartY = dividerY + 31.5;
  const quoteEndY = 518;
  const maxQuoteHeight = quoteEndY - (quoteStartY + 30);

  let fontSize = 29;
  let lineHeight = 40;
  let quoteLines: string[] = [];

  for (let size = 29; size >= 15; size -= 1) {
    fontSize = size;
    lineHeight = Math.round(size * 1.38);
    ctx.font = `300 ${fontSize}px ${serif}`;

    const tempLines = wrapLines(ctx, `"${quote}"`, quoteWidth, 20);
    const totalHeight = tempLines.length * lineHeight;
    if (totalHeight <= maxQuoteHeight) {
      quoteLines = tempLines;
      break;
    }
    if (size === 15) {
      const maxLines = Math.floor(maxQuoteHeight / lineHeight);
      quoteLines = wrapLines(ctx, `"${quote}"`, quoteWidth, maxLines);
    }
  }

  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentX, quoteStartY);
  ctx.lineTo(contentX, quoteEndY);
  ctx.stroke();

  ctx.fillStyle = '#10b981';
  ctx.font = `900 28px ${serif}`;
  ctx.fillText('"', contentX - 6, quoteStartY + 9);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `300 ${fontSize}px ${serif}`;
  let reviewY = quoteStartY + 30;
  for (const line of quoteLines) {
    ctx.fillText(line, contentX + 32, reviewY);
    reviewY += lineHeight;
  }

  ctx.fillStyle = '#10b981';
  ctx.fillRect(mainWidth, 0, sidebarWidth, height);

  const status = formatStatus(input.status).toUpperCase();
  drawRoundedRect(ctx, mainWidth + 32, 32, sidebarWidth - 64, 58, 14);
  ctx.fillStyle = '#020617';
  ctx.fill();
  ctx.fillStyle = '#34d399';
  ctx.font = `900 20px ${inter}`;
  const statusWidth = ctx.measureText(status).width;
  ctx.fillText(status, mainWidth + (sidebarWidth - statusWidth) / 2, 68);

  ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
  ctx.font = `900 18px ${inter}`;
  const handle = truncateText(input.authorHandle ? `@${input.authorHandle.replace(/^@/, '')}` : '@skylog', 26);
  const handleWidth = ctx.measureText(handle).width;
  ctx.fillText(handle, mainWidth + (sidebarWidth - handleWidth) / 2, 126);

  const statX = mainWidth + 32;

  const primaryStats: [string, string][] = [];
  if (input.rating) {
    const rVal = input.rating / 2;
    const ratingStr = rVal % 1 === 0 ? String(rVal) : rVal.toFixed(1);
    primaryStats.push(['Rating', `${ratingStr} / 5`]);
  }
  if (input.hoursPlayed) {
    primaryStats.push(['Time Played', formatHours(input.hoursPlayed)]);
  }
  if (input.platform) {
    primaryStats.push(['Platform', input.platform]);
  }

  const details: [string, string][] = [];
  if (input.recommended != null) {
    details.push(['Recommended', input.recommended ? 'YES' : 'NO']);
  }
  if (input.difficulty) {
    details.push(['Difficulty', truncateText(input.difficulty, 18)]);
  }
  if (input.mood) {
    details.push(['Mood', truncateText(input.mood, 22)]);
  }
  if (input.startDateLabel) {
    details.push(['Start Date', truncateText(input.startDateLabel, 22)]);
  }

  const allFields = [...primaryStats, ...details];
  const N = allFields.length;
  const startY = 152;
  const endY = 512;
  const totalSpan = endY - startY;
  let step = 76;
  if (N > 1) {
    step = Math.min(88, totalSpan / (N - 1));
  }

  currentY = startY;
  for (const [label, value] of allFields) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.68)';
    ctx.font = `800 13px ${inter}`;
    ctx.fillText(label.toUpperCase(), statX, currentY);
    ctx.fillStyle = '#020617';
    const valueMaxWidth = sidebarWidth - 64;
    const sizeProbe = label === 'Platform'
      ? value.split(/\s+/).reduce((longest, word) => (word.length > longest.length ? word : longest), value)
      : value;
    const valueSize = fitText(ctx, sizeProbe, valueMaxWidth, 26, 18, '900', inter);
    ctx.font = `900 ${valueSize}px ${inter}`;
    const valueLines = label === 'Platform' ? wrapLines(ctx, value, valueMaxWidth, 2) : [value];
    valueLines.forEach((line, index) => {
      ctx.fillText(line, statX, currentY + 26 + index * Math.round(valueSize * 1.05));
    });
    currentY += step;
  }

  ctx.strokeStyle = 'rgba(2, 6, 23, 0.2)';
  ctx.beginPath();
  ctx.moveTo(mainWidth + 32, 568);
  ctx.lineTo(width - 32, 568);
  ctx.stroke();

  ctx.fillStyle = 'rgba(2, 6, 23, 0.62)';
  ctx.font = `900 16px ${inter}`;
  const dateText = truncateText(input.dateLabel || formatDateLabel(input.endDateLabel) || formatDateLabel(input.startDateLabel), 24).toUpperCase();
  ctx.fillText(dateText, mainWidth + 32, height - 32);
  const hashtag = '#skylog';
  const tagWidth = ctx.measureText(hashtag).width;
  ctx.fillText(hashtag, width - 32 - tagWidth, height - 32);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 24px ${inter}`;
  const site = 'skylog.social';
  const siteWidth = ctx.measureText(site).width;
  ctx.fillText(site, heroWidth + (contentWidth - siteWidth) / 2, height - 24);

  ctx.restore();
  return await canvasToBlob(canvas);
}

export async function createReviewImageBlob(input: BaseShareInput): Promise<Blob> {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get 2d context');
  ctx.scale(2, 2);

  const inter = 'Inter, Arial, sans-serif';
  const serif = 'Merriweather, Georgia, serif';
  const review = truncateText(input.review || '', 280);

  ctx.fillStyle = '#07080d';
  ctx.fillRect(0, 0, width, height);

  const bgLeft = ctx.createRadialGradient(180, 120, 0, 180, 120, 360);
  bgLeft.addColorStop(0, 'rgba(52, 211, 153, 0.16)');
  bgLeft.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = bgLeft;
  ctx.fillRect(0, 0, width, height);

  const bgRight = ctx.createRadialGradient(1020, 80, 0, 1020, 80, 320);
  bgRight.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
  bgRight.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = bgRight;
  ctx.fillRect(0, 0, width, height);

  drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 28);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#34d399';
  ctx.font = `800 12px ${inter}`;
  ctx.fillText('SKYLOG // REVIEW', 88, 96);
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.3)';
  ctx.beginPath();
  ctx.moveTo(250, 92);
  ctx.lineTo(width - 88, 92);
  ctx.stroke();

  const title = truncateText(input.gameTitle, 56).toUpperCase();
  const titleWidth = width - 176;
  const titleSize = fitText(ctx, title, titleWidth, 72, 42, '900', inter);
  ctx.fillStyle = '#f8fafc';
  ctx.font = `900 ${titleSize}px ${inter}`;
  const titleLines = wrapLines(ctx, title, titleWidth, 2);
  let y = 172;
  for (const line of titleLines) {
    ctx.fillText(line, 88, y);
    y += titleSize * 0.92;
  }

  const sub = truncateText(input.authorHandle ? `@${input.authorHandle.replace(/^@/, '')}` : 'skylog.social', 28);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `300 22px ${serif}`;
  ctx.fillRect(88, 208, 8, 8);
  ctx.fillText(sub, 112, 216);

  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(88, 254);
  ctx.lineTo(88, height - 136);
  ctx.stroke();

  ctx.fillStyle = '#10b981';
  ctx.font = `900 30px ${serif}`;
  ctx.fillText('"', 78, 268);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `300 38px ${serif}`;
  const quoteLines = wrapLines(ctx, `"${review}"`, width - 240, 7);
  let quoteY = 300;
  for (const line of quoteLines) {
    ctx.fillText(line, 126, quoteY);
    quoteY += 50;
  }

  ctx.fillStyle = '#34d399';
  ctx.font = `900 12px ${inter}`;
  ctx.fillText('#skylog', 88, height - 84);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('Full review linked in thread', 170, height - 84);
  ctx.fillStyle = '#f8fafc';
  const site = 'skylog.social';
  const siteWidth = ctx.measureText(site).width;
  ctx.fillText(site, width - 88 - siteWidth, height - 84);

  return await canvasToBlob(canvas);
}
