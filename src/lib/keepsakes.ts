import { getBouquetRecipeInfo } from '../components/BouquetIntro';
import { formatTanggal } from './format';

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1800);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const allLines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      allLines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) allLines.push(current);
        current = word;
      }
    }
    if (current) allLines.push(current);
  }
  return allLines;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function slugifyName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'kenangan';
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke?: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
  ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
  ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

function drawStarTrio(ctx: CanvasRenderingContext2D, rightX: number, cy: number) {
  drawFourPointStar(ctx, rightX - 44, cy, 9, '#C8F55A');
  drawFourPointStar(ctx, rightX - 24, cy, 12, '#FFE75C');
  drawFourPointStar(ctx, rightX - 6, cy, 9, '#171717');
}

function drawPillBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bg: string,
  textColor = '#171717',
  borderColor?: string
): number {
  ctx.save();
  ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
  const tw = ctx.measureText(text).width;
  const padX = 18;
  const w = tw + padX * 2;
  const h = 34;

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 999);
  ctx.fill();
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = textColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX, y + h / 2 + 1);
  ctx.restore();
  return w;
}

function drawSoftBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient lime & yellow radial glows matching website background
  const g1 = ctx.createRadialGradient(width * 0.08, height * 0.06, 0, width * 0.08, height * 0.06, width * 0.42);
  g1.addColorStop(0, 'rgba(200, 245, 90, 0.34)');
  g1.addColorStop(1, 'rgba(200, 245, 90, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, width, height);

  const g2 = ctx.createRadialGradient(width * 0.92, height * 0.14, 0, width * 0.92, height * 0.14, width * 0.4);
  g2.addColorStop(0, 'rgba(255, 231, 92, 0.36)');
  g2.addColorStop(1, 'rgba(255, 231, 92, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, width, height);

  const g3 = ctx.createRadialGradient(width * 0.84, height * 0.9, 0, width * 0.84, height * 0.9, width * 0.44);
  g3.addColorStop(0, 'rgba(200, 245, 90, 0.22)');
  g3.addColorStop(1, 'rgba(200, 245, 90, 0)');
  ctx.fillStyle = g3;
  ctx.fillRect(0, 0, width, height);
}

export async function renderLetterPng({
  profileName,
  letterBody,
  submittedAt,
  avatarUrl,
}: {
  profileName: string;
  letterBody: string;
  submittedAt: string | null;
  avatarUrl?: string | null;
}): Promise<{ blob: Blob; filename: string }> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 1080;
  const cardX = 56;
  const cardW = width - cardX * 2;
  const innerPadX = 60;
  const textW = cardW - innerPadX * 2;
  const formattedDate = formatTanggal(submittedAt);

  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = width;
  probeCanvas.height = 100;
  const probe = probeCanvas.getContext('2d');
  if (!probe) throw new Error('Canvas tidak tersedia.');

  probe.font = '400 22px "Plus Jakarta Sans", system-ui, sans-serif';
  const letterLines = wrapTextLines(probe, letterBody, textW);

  // Compute total height
  let contentH = 0;
  contentH += 64; // top padding inside card
  contentH += 110; // header row
  contentH += 36; // divider gap
  contentH += letterLines.reduce((acc, l) => acc + (l === '' ? 20 : 34), 0);
  contentH += 112; // footer

  const cardY = 56;
  const totalHeight = Math.max(1200, cardY * 2 + contentH);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');

  drawSoftBackdrop(ctx, width, totalHeight);

  const cardH = totalHeight - cardY * 2;
  // Soft drop shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY + 8, cardW, cardH, 28);
  ctx.fill();
  ctx.restore();

  // Main rounded card
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 28);
  ctx.fill();
  ctx.strokeStyle = '#171717';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Accent stripe at bottom of letter card (clipped)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 28);
  ctx.clip();
  ctx.fillStyle = '#C8F55A';
  ctx.fillRect(cardX, cardY + cardH - 12, cardW, 12);
  ctx.restore();

  const textX = cardX + innerPadX;
  let y = cardY + 60;

  // Top decorative sparkle
  drawStarTrio(ctx, cardX + cardW - innerPadX, y + 22);

  // Avatar
  if (avatarUrl) {
    try {
      const avImg = await loadImage(avatarUrl);
      const sz = 78;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(textX, y, sz, sz, 18);
      ctx.clip();
      const s = Math.max(sz / avImg.width, sz / avImg.height);
      ctx.drawImage(
        avImg,
        textX + sz / 2 - (avImg.width * s) / 2,
        y + sz / 2 - (avImg.height * s) / 2,
        avImg.width * s,
        avImg.height * s
      );
      ctx.restore();
      ctx.strokeStyle = '#171717';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(textX, y, sz, sz, 18);
      ctx.stroke();
    } catch {
      // ignore avatar decode fallback
    }
  }

  const headX = avatarUrl ? textX + 98 : textX;
  drawPillBadge(ctx, 'Dari Gege buat lu', headX, y + 2, '#C8F55A', '#171717');

  // Mixed fonts title: bold Bricolage + italic Fraunces
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#171717';
  ctx.font = '800 42px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
  const prefix = 'Hey, ';
  ctx.fillText(prefix, headX, y + 80);
  const prefixW = ctx.measureText(prefix).width;
  ctx.font = 'italic 700 44px "Fraunces", Georgia, serif';
  ctx.fillText(profileName, headX + prefixW, y + 80);

  y += 116;
  ctx.strokeStyle = 'rgba(23, 23, 23, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(textX, y);
  ctx.lineTo(cardX + cardW - innerPadX, y);
  ctx.stroke();

  y += 42;
  ctx.fillStyle = '#171717';
  ctx.font = '400 22px "Plus Jakarta Sans", system-ui, sans-serif';
  for (const line of letterLines) {
    if (line === '') {
      y += 20;
    } else {
      ctx.fillText(line, textX, y);
      y += 34;
    }
  }

  // Footer
  ctx.strokeStyle = 'rgba(23, 23, 23, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(textX, totalHeight - cardY - 76);
  ctx.lineTo(cardX + cardW - innerPadX, totalHeight - cardY - 76);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#171717';
  ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`From Gege to You · Dikirim ${formattedDate}`, textX, totalHeight - cardY - 40);
  drawStarTrio(ctx, cardX + cardW - innerPadX, totalHeight - cardY - 45);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) throw new Error('Gagal membuat gambar surat.');

  return {
    blob,
    filename: `surat-${slugifyName(profileName)}.png`,
  };
}

export async function renderBouquetPng({
  profileId,
  profileName,
  svgElement,
}: {
  profileId: number;
  profileName: string;
  svgElement: SVGSVGElement;
}): Promise<{ blob: Blob; filename: string }> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const info = getBouquetRecipeInfo(profileId, profileName);
  const width = 1080;
  const height = 1360;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');

  drawSoftBackdrop(ctx, width, height);

  const cardX = 56;
  const cardY = 56;
  const cardW = width - 112;
  const cardH = height - 112;

  // Soft shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY + 8, cardW, cardH, 28);
  ctx.fill();

  // Main card
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 28);
  ctx.fill();
  ctx.strokeStyle = '#171717';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top sparkles
  drawFourPointStar(ctx, cardX + 64, cardY + 68, 16, '#C8F55A');
  drawFourPointStar(ctx, cardX + cardW - 64, cardY + 68, 16, '#FFE75C');

  // Centered pill badge
  ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
  const badgeText = 'Dari Gege to You · Buket Bunga';
  const bw = ctx.measureText(badgeText).width + 36;
  drawPillBadge(ctx, badgeText, width / 2 - bw / 2, cardY + 48, '#C8F55A', '#171717');

  // Mixed fonts title: bold Bricolage + italic Fraunces in yellow chip
  ctx.textBaseline = 'alphabetic';
  const t1 = 'Buket Buat ';
  ctx.font = '800 50px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
  const t1W = ctx.measureText(t1).width;
  ctx.font = 'italic 700 50px "Fraunces", Georgia, serif';
  const t2W = ctx.measureText(profileName).width;
  const chipPad = 24;
  const totalTitleW = t1W + t2W + chipPad * 2;
  const startX = width / 2 - totalTitleW / 2;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#171717';
  ctx.font = '800 50px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(t1, startX, cardY + 150);

  // Sunny yellow pill behind profile name
  ctx.fillStyle = '#FFE75C';
  ctx.beginPath();
  ctx.roundRect(startX + t1W, cardY + 102, t2W + chipPad * 2, 62, 999);
  ctx.fill();
  ctx.strokeStyle = '#171717';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = 'italic 700 48px "Fraunces", Georgia, serif';
  ctx.fillStyle = '#171717';
  ctx.fillText(profileName, startX + t1W + chipPad, cardY + 148);

  // Subtitle
  ctx.textAlign = 'center';
  ctx.fillStyle = '#525252';
  ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(info.subtitle, width / 2, cardY + 202);

  // Soft white rounded stage behind bouquet
  const stageX = cardX + 58;
  const stageY = cardY + 230;
  const stageW = cardW - 116;
  const stageH = 776;
  ctx.fillStyle = '#F5F5F2';
  ctx.beginPath();
  ctx.roundRect(stageX, stageY, stageW, stageH, 24);
  ctx.fill();

  // Serialize clean SVG to high-res image
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', '860');
  cloned.setAttribute('height', '878');
  const svgXml = new XMLSerializer().serializeToString(cloned);
  const svgBlob = new Blob([svgXml], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const svgImg = await loadImage(svgUrl);
    const drawW = 730;
    const drawH = 746;
    ctx.drawImage(svgImg, width / 2 - drawW / 2, stageY + 14, drawW, drawH);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }

  // Ingredients footer
  const ingLabel = 'Isi buket lu';
  ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
  const ilw = ctx.measureText(ingLabel).width + 36;
  drawPillBadge(ctx, ingLabel, width / 2 - ilw / 2, cardY + 1044, '#FFE75C', '#171717');

  ctx.textAlign = 'center';
  ctx.fillStyle = '#171717';
  ctx.font = '500 21px "Plus Jakarta Sans", system-ui, sans-serif';
  const recipeLines = wrapTextLines(ctx, info.ingredients.join('  ·  '), cardW - 140);
  recipeLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, cardY + 1118 + idx * 32);
  });

  drawStarTrio(ctx, width / 2 + 25, cardY + cardH - 42);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) throw new Error('Gagal membuat gambar buket.');

  return {
    blob,
    filename: `buket-${slugifyName(profileName)}.png`,
  };
}
