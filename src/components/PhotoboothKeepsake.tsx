import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Check, Download, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { formatTanggal } from '../lib/format';
import { triggerBlobDownload } from '../lib/keepsakes';
import { playShutterSound, playTapSound } from '../lib/sound';
import type { AvatarKey, SongSelection } from '../types';
import { BouquetIllustration } from './BouquetIntro';
import { ProfileAvatar, StarAccent, VintageCornerFlourishes } from './ScrapbookArt';

type PrintStage = 'ready' | 'flashing' | 'printed';
type PostcardThemeKey = 'cream' | 'parchment' | 'ivory' | 'espresso';
type PhotoFilterKey = 'vintage' | 'normal' | 'bw' | 'warm';

export interface PhotoboothKeepsakeHandle {
  buildPng: () => Promise<{ blob: Blob; filename: string }>;
}

interface PostcardThemeConfig {
  label: string;
  cardBg: string;
  dotColor: string;
  borderColor: string;
  innerBorderColor: string;
  kickerColor: string;
  textColor: string;
  mutedColor: string;
  ruleColor: string;
  stampBg: string;
  stampAccent: string;
  photoMatBg: string;
  swatchColor: string;
}

const POSTCARD_THEMES: Record<PostcardThemeKey, PostcardThemeConfig> = {
  cream: {
    label: 'Soft White',
    cardBg: '#F5F5F2',
    dotColor: 'rgba(23, 23, 23, 0.04)',
    borderColor: '#171717',
    innerBorderColor: '#A3A3A3',
    kickerColor: '#171717',
    textColor: '#171717',
    mutedColor: '#525252',
    ruleColor: '#A3A3A3',
    stampBg: '#FFFFFF',
    stampAccent: '#171717',
    photoMatBg: '#FFFFFF',
    swatchColor: '#F5F5F2',
  },
  parchment: {
    label: 'Fresh Lime',
    cardBg: '#C8F55A',
    dotColor: 'rgba(23, 23, 23, 0.05)',
    borderColor: '#171717',
    innerBorderColor: 'rgba(23, 23, 23, 0.35)',
    kickerColor: '#171717',
    textColor: '#171717',
    mutedColor: '#333333',
    ruleColor: 'rgba(23, 23, 23, 0.3)',
    stampBg: '#FFFFFF',
    stampAccent: '#171717',
    photoMatBg: '#F5F5F2',
    swatchColor: '#C8F55A',
  },
  ivory: {
    label: 'Sunny Yellow',
    cardBg: '#FFE75C',
    dotColor: 'rgba(23, 23, 23, 0.05)',
    borderColor: '#171717',
    innerBorderColor: 'rgba(23, 23, 23, 0.3)',
    kickerColor: '#171717',
    textColor: '#171717',
    mutedColor: '#333333',
    ruleColor: 'rgba(23, 23, 23, 0.3)',
    stampBg: '#FFFFFF',
    stampAccent: '#171717',
    photoMatBg: '#F5F5F2',
    swatchColor: '#FFE75C',
  },
  espresso: {
    label: 'Almost Black',
    cardBg: '#171717',
    dotColor: 'rgba(255, 255, 255, 0.05)',
    borderColor: '#C8F55A',
    innerBorderColor: '#404040',
    kickerColor: '#C8F55A',
    textColor: '#FFFFFF',
    mutedColor: '#A3A3A3',
    ruleColor: '#404040',
    stampBg: '#262626',
    stampAccent: '#FFE75C',
    photoMatBg: '#1F1F1F',
    swatchColor: '#171717',
  },
};

const PHOTO_FILTERS: Array<{
  key: PhotoFilterKey;
  label: string;
  cssFilter: string;
  canvasFilter: string;
  overlayTint: string | null;
}> = [
  {
    key: 'vintage',
    label: 'Vintage',
    cssFilter: 'sepia(0.32) contrast(1.05) brightness(1.01)',
    canvasFilter: 'sepia(32%) contrast(105%) brightness(101%)',
    overlayTint: 'rgba(212, 185, 150, 0.14)',
  },
  {
    key: 'normal',
    label: 'Asli',
    cssFilter: 'none',
    canvasFilter: 'none',
    overlayTint: null,
  },
  {
    key: 'bw',
    label: 'Monokrom',
    cssFilter: 'grayscale(1) contrast(1.08)',
    canvasFilter: 'grayscale(100%) contrast(108%)',
    overlayTint: 'rgba(52, 39, 31, 0.06)',
  },
  {
    key: 'warm',
    label: 'Hangat',
    cssFilter: 'sepia(0.18) saturate(1.08) contrast(1.03)',
    canvasFilter: 'sepia(18%) saturate(108%) contrast(103%)',
    overlayTint: 'rgba(166, 124, 82, 0.1)',
  },
];

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(`${last}…`).width <= maxWidth) {
      const usedWords = lines.join(' ').split(/\s+/).length;
      if (usedWords < words.length) {
        lines[maxLines - 1] = `${last.replace(/[.,;!?]+$/, '')}…`;
      }
    }
  }
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawCornerFlourish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  _sx: 1 | -1,
  _sy: 1 | -1,
  color: string
) {
  const r = 9;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
  ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
  ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export const PhotoboothKeepsake = forwardRef<
  PhotoboothKeepsakeHandle,
  {
    profileId?: number;
    profileName: string;
    avatarKey: AvatarKey;
    avatarUrl?: string | null;
    photos?: Array<string | null>;
    submittedAt: string | null;
    letterBody?: string;
    remindItems: string[];
    loveItems: string[];
    songs: SongSelection[];
  }
>(function PhotoboothKeepsake(
  {
    profileId = 1,
    profileName,
    avatarKey,
    avatarUrl,
    photos = [null, null, null, null],
    submittedAt,
    letterBody = '',
    songs,
  },
  ref
) {
  const [printStage, setPrintStage] = useState<PrintStage>('ready');
  const [isFlipped, setIsFlipped] = useState(false);
  const [cardTheme, setCardTheme] = useState<PostcardThemeKey>('cream');
  const [photoFilter, setPhotoFilter] = useState<PhotoFilterKey>('bw');
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState<number>(0);
  const [showPhotoCaption, setShowPhotoCaption] = useState(true);
  const [showCustomizer, setShowCustomizer] = useState(false);

  const [downloading, setDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const printTimersRef = useRef<number[]>([]);
  const bouquetStampSvgRef = useRef<SVGSVGElement | null>(null);

  const availablePhotos = useMemo(() => {
    const items: Array<{ index: number; url: string }> = [];
    photos.forEach((p, idx) => {
      if (p) items.push({ index: idx, url: p });
    });
    return items;
  }, [photos]);

  useEffect(() => {
    if (availablePhotos.length > 0 && !photos[selectedPhotoIdx]) {
      setSelectedPhotoIdx(availablePhotos[0].index);
    }
  }, [availablePhotos, photos, selectedPhotoIdx]);

  const clearPrintTimers = useCallback(() => {
    for (const t of printTimersRef.current) {
      window.clearTimeout(t);
    }
    printTimersRef.current = [];
  }, []);

  const triggerPrintAnimation = useCallback(() => {
    clearPrintTimers();
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setPrintStage('printed');
      return;
    }

    setPrintStage('ready');
    const t1 = window.setTimeout(() => {
      setPrintStage('flashing');
    }, 120);
    const t2 = window.setTimeout(() => {
      setPrintStage('printed');
    }, 340);
    printTimersRef.current = [t1, t2];
  }, [clearPrintTimers]);

  useEffect(() => {
    triggerPrintAnimation();
    return () => clearPrintTimers();
  }, [triggerPrintAnimation, clearPrintTimers]);

  const theme = POSTCARD_THEMES[cardTheme];
  const activeFilter = PHOTO_FILTERS.find((f) => f.key === photoFilter) ?? PHOTO_FILTERS[0];
  const activePhotoUrl = photos[selectedPhotoIdx] ?? availablePhotos[0]?.url ?? null;
  const primarySong = songs[0] ?? null;
  const formattedDate = formatTanggal(submittedAt);
  const fullLetterText =
    letterBody.trim() ||
    'Makasih udah jadi bagian dari cerita gw — sehat & bahagia terus yak.';
  const songLabel = primarySong
    ? `♪ ${primarySong.trackName} — ${primarySong.artistName}`
    : 'A little bit of the past, stored safely.';

  const buildPng = useCallback(
    async (side: 'front' | 'back' = 'front'): Promise<{ blob: Blob; filename: string }> => {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const width = 1480;
    const height = 1000;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia.');

    // Modern Fresh Lime / Sunny Yellow rounded postcard canvas
    ctx.fillStyle = theme.cardBg;
    ctx.beginPath();
    ctx.roundRect(12, 12, width - 24, height - 24, 34);
    ctx.fill();
    ctx.strokeStyle = theme.borderColor;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Subtle dot grid inside card
    ctx.fillStyle = theme.dotColor;
    for (let gx = 40; gx < width - 40; gx += 32) {
      for (let gy = 40; gy < height - 40; gy += 32) {
        ctx.beginPath();
        ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Inner hairline frame
    ctx.strokeStyle = theme.innerBorderColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(34, 34, width - 68, height - 68, 24);
    ctx.stroke();

    // Corner sparkle accents
    drawCornerFlourish(ctx, 54, 54, 1, 1, theme.kickerColor);
    drawCornerFlourish(ctx, width - 54, 54, -1, 1, theme.kickerColor);
    drawCornerFlourish(ctx, 54, height - 54, 1, -1, theme.kickerColor);
    drawCornerFlourish(ctx, width - 54, height - 54, -1, -1, theme.kickerColor);

    const safeName = profileName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'kenangan';

    // BACK SIDE PNG: Full letter from Gege to the visitor
    if (side === 'back') {
      const padX = 96;
      const contentW = width - padX * 2;

      // Top lime pill badge
      const bText = `Dari Gege buat ${profileName}`;
      ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
      const btw = ctx.measureText(bText).width + 38;
      ctx.fillStyle = '#C8F55A';
      ctx.beginPath();
      ctx.roundRect(padX, 82, btw, 40, 999);
      ctx.fill();
      ctx.strokeStyle = '#171717';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#171717';
      ctx.textAlign = 'left';
      ctx.fillText(bText, padX + 19, 108);

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.mutedColor;
      ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(formattedDate, width - padX, 108);

      // Mixed font heading
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.textColor;
      ctx.font = '800 50px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
      const pre = 'Buat ';
      ctx.fillText(pre, padX, 184);
      const preW = ctx.measureText(pre).width;
      ctx.font = 'italic 700 52px "Fraunces", Georgia, serif';
      ctx.fillText(profileName, padX + preW, 184);

      ctx.strokeStyle = theme.ruleColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(padX, 212);
      ctx.lineTo(width - padX, 212);
      ctx.stroke();

      // Letter body paragraphs
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.textColor;
      ctx.font = '400 24px "Plus Jakarta Sans", system-ui, sans-serif';
      const maxLines = 15;
      const lineH = 38;
      let cursorY = 266;
      const allLines: string[] = [];
      for (const para of fullLetterText.split(/\n+/)) {
        const cleaned = para.trim();
        if (!cleaned) continue;
        const wrapped = wrapCanvasText(ctx, cleaned, contentW, Math.max(1, maxLines - allLines.length));
        allLines.push(...wrapped);
        if (allLines.length < maxLines) allLines.push('');
        if (allLines.length >= maxLines) break;
      }
      while (allLines.length > 0 && allLines[allLines.length - 1] === '') {
        allLines.pop();
      }
      allLines.slice(0, maxLines).forEach((line) => {
        if (line) ctx.fillText(line, padX, cursorY);
        cursorY += lineH;
      });

      // Sign-off footer
      ctx.strokeStyle = theme.ruleColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, height - 118);
      ctx.lineTo(width - padX, height - 118);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = theme.textColor;
      ctx.font = 'italic 700 25px "Fraunces", Georgia, serif';
      ctx.fillText('Dari: gw, Gege', padX, height - 74);

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.mutedColor;
      ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('From Gege to You · Sisi Belakang', width - padX, height - 74);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Gagal bikin gambar PNG.');
      return { blob, filename: `postcard-${safeName}-surat.png` };
    }

    // FRONT SIDE PNG: Rounded Photo Card + Bouquet Postage Stamp
    const frameX = 82;
    const frameY = 104;
    const frameW = 604;
    const frameH = 782;

    ctx.save();
    ctx.translate(frameX + frameW / 2, frameY + frameH / 2);
    ctx.rotate(-0.014);
    ctx.translate(-(frameX + frameW / 2), -(frameY + frameH / 2));

    // Photo card soft shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.beginPath();
    ctx.roundRect(frameX + 6, frameY + 10, frameW, frameH, 24);
    ctx.fill();

    // Rounded Photo card
    ctx.fillStyle = theme.stampBg;
    ctx.beginPath();
    ctx.roundRect(frameX, frameY, frameW, frameH, 24);
    ctx.fill();
    ctx.strokeStyle = theme.borderColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const imgX = frameX + 26;
    const imgY = frameY + 26;
    const imgW = frameW - 52;
    const imgH = frameH - 116;

    if (activePhotoUrl) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(imgX, imgY, imgW, imgH, 16);
      ctx.clip();

      try {
        const img = await loadImage(activePhotoUrl);
        const scale = Math.max(imgW / img.width, imgH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = imgX + (imgW - dw) / 2;
        const dy = imgY + (imgH - dh) / 2;

        ctx.save();
        if ('filter' in ctx && activeFilter.canvasFilter !== 'none') {
          ctx.filter = activeFilter.canvasFilter;
        }
        ctx.drawImage(img, dx, dy, dw, dh);
        ctx.restore();

        if (activeFilter.overlayTint) {
          ctx.fillStyle = activeFilter.overlayTint;
          ctx.fillRect(imgX, imgY, imgW, imgH);
        }
      } catch {
        ctx.fillStyle = theme.photoMatBg;
        ctx.fillRect(imgX, imgY, imgW, imgH);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = theme.photoMatBg;
      ctx.beginPath();
      ctx.roundRect(imgX, imgY, imgW, imgH, 16);
      ctx.fill();

      const cx = imgX + imgW / 2;
      const cy = imgY + imgH / 2 - 44;

      if (avatarUrl) {
        try {
          const avImg = await loadImage(avatarUrl);
          const r = 74;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.clip();
          const avScale = Math.max((r * 2) / avImg.width, (r * 2) / avImg.height);
          const aw = avImg.width * avScale;
          const ah = avImg.height * avScale;
          ctx.drawImage(avImg, cx - aw / 2, cy - ah / 2, aw, ah);
          ctx.restore();
          ctx.strokeStyle = theme.borderColor;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        } catch {
          ctx.fillStyle = '#C8F55A';
          ctx.beginPath();
          ctx.arc(cx, cy, 60, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#C8F55A';
        ctx.beginPath();
        ctx.arc(cx, cy, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#171717';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#171717';
        ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✦', cx, cy + 14);
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = theme.textColor;
      ctx.font = '800 42px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`Buat ${profileName}`, cx, cy + 128);

      ctx.fillStyle = theme.mutedColor;
      ctx.font = 'italic 600 22px "Fraunces", Georgia, serif';
      ctx.fillText('Kenangan dari Gege', cx, cy + 168);
    }

    ctx.strokeStyle = theme.borderColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(imgX, imgY, imgW, imgH, 16);
    ctx.stroke();

    if (showPhotoCaption) {
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.textColor;
      ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${profileName}  ·  ${formattedDate}`, frameX + frameW / 2, frameY + frameH - 36);
    }

    ctx.restore();

    // Vertical postcard center divider
    const divX = 744;
    ctx.strokeStyle = theme.ruleColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(divX, 96);
    ctx.lineTo(divX, height - 96);
    ctx.stroke();

    // Right column: Postcard bouquet postage stamp, wavy postmark & address lines
    const rightX = 796;
    const rightW = width - rightX - 78;

    // Large Bouquet Postage Stamp (top-right)
    const stampW = 248;
    const stampH = 294;
    const stampX = width - 78 - stampW;
    const stampY = 104;

    ctx.fillStyle = theme.stampBg;
    ctx.beginPath();
    ctx.roundRect(stampX, stampY, stampW, stampH, 20);
    ctx.fill();
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = theme.borderColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(stampX, stampY, stampW, stampH, 20);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = theme.innerBorderColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(stampX + 14, stampY + 14, stampW - 28, stampH - 28, 14);
    ctx.stroke();

    // Draw serialized Bouquet SVG inside the stamp
    if (bouquetStampSvgRef.current) {
      try {
        const clone = bouquetStampSvgRef.current.cloneNode(true) as SVGSVGElement;
        clone.setAttribute('width', '460');
        clone.setAttribute('height', '470');
        const svgStr = new XMLSerializer().serializeToString(clone);
        const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        const svgUrl = URL.createObjectURL(svgBlob);
        try {
          const bImg = await loadImage(svgUrl);
          ctx.drawImage(bImg, stampX + 26, stampY + 26, stampW - 52, stampH - 86);
        } finally {
          URL.revokeObjectURL(svgUrl);
        }
      } catch {
        ctx.fillStyle = theme.stampAccent;
        ctx.textAlign = 'center';
        ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('✦', stampX + stampW / 2, stampY + 150);
      }
    }

    ctx.fillStyle = theme.stampAccent;
    ctx.textAlign = 'center';
    ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('GEGE POST · 2026', stampX + stampW / 2, stampY + stampH - 26);

    // Wavy cancellation lines over left edge of stamp
    ctx.strokeStyle = theme.mutedColor;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 2;
    for (let wIdx = 0; wIdx < 4; wIdx++) {
      const wy = stampY + 62 + wIdx * 24;
      ctx.beginPath();
      ctx.moveTo(stampX - 64, wy);
      ctx.bezierCurveTo(stampX - 38, wy - 10, stampX - 14, wy + 10, stampX + 18, wy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Postcard Header Pill on left of stamp
    ctx.fillStyle = '#FFE75C';
    ctx.beginPath();
    ctx.roundRect(rightX, 114, 152, 36, 999);
    ctx.fill();
    ctx.strokeStyle = '#171717';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#171717';
    ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('POST CARD', rightX + 30, 137);

    // Mixed font recipient title
    ctx.fillStyle = theme.textColor;
    ctx.font = '800 50px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Buat', rightX, 212);
    ctx.font = 'italic 700 52px "Fraunces", Georgia, serif';
    ctx.fillText(profileName, rightX, 268);

    ctx.fillStyle = theme.mutedColor;
    ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('surat ada di', rightX, 316);
    ctx.fillText('sisi belakang →', rightX, 344);

    // Hairline separator
    ctx.strokeStyle = theme.ruleColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rightX, 444);
    ctx.lineTo(rightX + rightW, 444);
    ctx.stroke();

    // Song highlight pill
    ctx.fillStyle = '#C8F55A';
    ctx.beginPath();
    ctx.roundRect(rightX, 474, primarySong ? 228 : 162, 32, 999);
    ctx.fill();
    ctx.fillStyle = '#171717';
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(primarySong ? 'SOUNDTRACK KENANGAN' : 'CATATAN KECIL', rightX + 18, 495);

    ctx.fillStyle = theme.mutedColor;
    ctx.font = '500 21px "Plus Jakarta Sans", system-ui, sans-serif';
    const songLines = wrapCanvasText(ctx, songLabel, rightW, 2);
    songLines.forEach((line, idx) => {
      ctx.fillText(line, rightX, 542 + idx * 32);
    });

    // Ruled signature address lines at bottom right
    const ruledStartY = 720;
    for (let r = 0; r < 3; r++) {
      const ly = ruledStartY + r * 62;
      ctx.strokeStyle = theme.ruleColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rightX, ly);
      ctx.lineTo(rightX + rightW, ly);
      ctx.stroke();
    }

    ctx.fillStyle = theme.textColor;
    ctx.font = 'italic 600 25px "Fraunces", Georgia, serif';
    ctx.fillText(`Kepada: ${profileName}`, rightX, ruledStartY - 12);
    ctx.fillText('Dari: Gege (selalu sehat & bahagia yak)', rightX, ruledStartY + 50);

    ctx.fillStyle = theme.mutedColor;
    ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`Dikirim · ${formattedDate}`, rightX, ruledStartY + 112);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob) throw new Error('Gagal bikin gambar PNG.');

    return {
      blob,
      filename: `postcard-${safeName}.png`,
    };
  }, [
    theme,
    activePhotoUrl,
    activeFilter,
    avatarUrl,
    profileName,
    formattedDate,
    showPhotoCaption,
    fullLetterText,
    songLabel,
    primarySong,
  ]);

  useImperativeHandle(
    ref,
    () => ({
      buildPng: () => buildPng('front'),
    }),
    [buildPng]
  );

  async function handleDownloadPostcard() {
    if (downloading) return;
    playTapSound();
    setDownloading(true);
    setDownloadError(null);
    setDownloadSuccess(false);
    try {
      const { blob, filename } = await buildPng('back');
      triggerBlobDownload(blob, filename);
      setDownloadSuccess(true);
    } catch {
      setDownloadError('Yah gagal nyiapin postcard-nya. Coba klik lagi bentar yak.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section aria-label="Postcard kenangan vintage" className="flex flex-col items-center w-full">
      {/* Playful Camera Housing */}
      <div className="relative w-full max-w-[330px] mx-auto z-20">
        <div className="relative bg-[#F5F5F2] border-[1.5px] border-[#171717] rounded-[24px] p-4 pb-5 shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
          <div className="flex items-center justify-between gap-3 bg-[#171717] rounded-[14px] px-3.5 py-2.5 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-5 rounded-[6px] bg-[#333333] border border-[#A3A3A3]" />
              <div className="relative w-8 h-5 rounded-[6px] bg-[#FFFFFF] overflow-hidden">
                <div
                  className={`photobooth-flash absolute inset-0 bg-[#FFE75C] ${
                    printStage === 'flashing' ? 'is-flashing' : ''
                  }`}
                />
              </div>
            </div>

            <span className="font-bold text-[10px] tracking-[0.14em] text-[#C8F55A]">
              GEGE · CAM
            </span>

            <button
              type="button"
              onClick={() => {
                playShutterSound();
                triggerPrintAnimation();
              }}
              title="Ulangi animasi cetak postcard"
              aria-label="Ulangi animasi cetak postcard"
              className="w-6 h-6 rounded-full bg-[#FFE75C] border-2 border-[#FFFFFF] hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-center py-1">
            <div className="relative w-20 h-20 rounded-full bg-[#FFFFFF] border-[1.5px] border-[#171717] flex items-center justify-center">
              <div className="w-14 h-14 rounded-full bg-[#171717] flex items-center justify-center">
                <div className="w-8 h-8 rounded-full bg-[#333333] border-2 border-[#C8F55A] relative">
                  <div className="w-2 h-2 rounded-full bg-[#FFFFFF] absolute top-1.5 left-1.5" />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 mx-2 h-2.5 rounded-full bg-[#171717]" />
        </div>
      </div>

      {/* Ejecting Flippable Editorial Postcard */}
      <div className="w-full max-w-[468px] mx-auto -mt-2 pt-1 overflow-visible px-1.5 pb-6 relative z-10">
        <div
          className={`postcard-eject postcard-flip-scene ${
            printStage === 'printed' ? 'is-printed' : ''
          }`}
        >
          <div className={`postcard-flip-inner ${isFlipped ? 'is-flipped' : ''}`}>
            {/* FRONT FACE: Photo + Bouquet Postage Stamp */}
            <div
              onClick={() => {
                playTapSound();
                setIsFlipped(true);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  playTapSound();
                  setIsFlipped(true);
                }
              }}
              aria-label="Balik postcard untuk membaca surat dari Gege"
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.borderColor,
                color: theme.textColor,
              }}
              className="postcard-flip-face relative border-[1.5px] rounded-[20px] p-3.5 sm:p-4 shadow-[0_8px_24px_rgba(0,0,0,0.08)] transition-colors duration-200 cursor-pointer"
            >
              <div
                className="relative border p-3 sm:p-4 h-full flex flex-col justify-between"
                style={{ borderColor: theme.innerBorderColor }}
              >
                <VintageCornerFlourishes />

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch flex-1">
                  {/* Left: Single Tilted Photo Frame */}
                  <div className="sm:col-span-6 flex items-center justify-center">
                    <div
                      style={{
                        backgroundColor: theme.stampBg,
                        borderColor: theme.borderColor,
                      }}
                      className="w-full border p-2 pb-2.5 shadow-[0_4px_14px_rgba(10,10,10,0.08)] -rotate-[1.2deg]"
                    >
                      <div
                        style={{
                          backgroundColor: theme.photoMatBg,
                          borderColor: theme.innerBorderColor,
                        }}
                        className="relative aspect-[4/4.3] w-full overflow-hidden border flex flex-col items-center justify-center text-center"
                      >
                        {activePhotoUrl ? (
                          <>
                            <img
                              src={activePhotoUrl}
                              alt={`Foto kenangan buat ${profileName}`}
                              style={{ filter: activeFilter.cssFilter }}
                              className="w-full h-full object-cover"
                            />
                            {activeFilter.overlayTint && (
                              <div
                                className="absolute inset-0 pointer-events-none"
                                style={{ backgroundColor: activeFilter.overlayTint }}
                              />
                            )}
                          </>
                        ) : (
                          <div className="p-3 flex flex-col items-center justify-center">
                            <ProfileAvatar
                              avatarKey={avatarKey}
                              avatarUrl={avatarUrl}
                              alt={`Foto profil ${profileName}`}
                              size="lg"
                              className="mb-2.5 rounded-none"
                            />
                            <p
                              className="font-display font-bold text-lg leading-tight"
                              style={{ color: theme.textColor }}
                            >
                              {profileName}
                            </p>
                            <p
                              className="text-[11px] italic mt-0.5"
                              style={{ color: theme.mutedColor }}
                            >
                              Kenangan dari Gege
                            </p>
                          </div>
                        )}
                      </div>

                      {showPhotoCaption && (
                        <p
                          className="text-center text-[11px] italic mt-2 truncate"
                          style={{ color: theme.mutedColor }}
                        >
                          {profileName} · {formattedDate}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Clean Front Header + Bouquet Postage Stamp + Address Lines */}
                  <div
                    className="sm:col-span-6 sm:border-l sm:pl-4 flex flex-col justify-between text-left"
                    style={{ borderColor: theme.ruleColor }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p
                          className="font-mono-index text-[9px] font-medium tracking-[0.16em] uppercase"
                          style={{ color: theme.kickerColor }}
                        >
                          POST CARD
                        </p>
                        <StarAccent size={12} color={theme.textColor} />
                      </div>

                      {/* Perforated Bouquet Postage Stamp + Wavy Postmark */}
                      <div className="relative flex justify-center my-2">
                        <svg
                          width="36"
                          height="28"
                          viewBox="0 0 36 28"
                          fill="none"
                          aria-hidden="true"
                          className="absolute -left-1 top-6 pointer-events-none opacity-45 z-10"
                          style={{ color: theme.mutedColor }}
                        >
                          <path d="M1 5C7 1 13 9 20 5C25 2 29 6 35 4" stroke="currentColor" strokeWidth="1.2" />
                          <path d="M1 14C7 10 13 18 20 14C25 11 29 15 35 13" stroke="currentColor" strokeWidth="1.2" />
                          <path d="M1 23C7 19 13 27 20 23C25 20 29 24 35 22" stroke="currentColor" strokeWidth="1.2" />
                        </svg>
                        <div
                          style={{
                            backgroundColor: theme.stampBg,
                            borderColor: theme.borderColor,
                          }}
                          className="w-[116px] border border-dashed p-1.5 pb-1 flex flex-col items-center"
                        >
                          <div
                            className="w-full border p-1 flex items-center justify-center"
                            style={{ borderColor: theme.innerBorderColor }}
                          >
                            <BouquetIllustration
                              profileId={profileId}
                              profileName={profileName}
                              animate={false}
                              svgRef={bouquetStampSvgRef}
                              className="w-full h-[98px] overflow-visible"
                            />
                          </div>
                          <span
                            className="font-mono-index text-[7px] font-semibold tracking-[0.14em] mt-1"
                            style={{ color: theme.stampAccent }}
                          >
                            GEGE POST · 2026
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 space-y-1.5">
                      <div
                        className="border-b pb-0.5 text-[11px] italic truncate"
                        style={{ borderColor: theme.ruleColor, color: theme.textColor }}
                      >
                        Kepada: {profileName}
                      </div>
                      <div
                        className="border-b pb-0.5 text-[11px] italic truncate"
                        style={{ borderColor: theme.ruleColor, color: theme.textColor }}
                      >
                        Dari: gw, Gege
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span
                          className="font-mono-index text-[9px]"
                          style={{ color: theme.mutedColor }}
                        >
                          {formattedDate}
                        </span>
                        <span
                          className="font-mono-index text-[9px] uppercase tracking-[0.06em]"
                          style={{ color: theme.kickerColor }}
                        >
                          Balik →
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* BACK FACE: Full Letter from Gege to the Visitor */}
            <div
              style={{
                backgroundColor: theme.cardBg,
                borderColor: theme.borderColor,
                color: theme.textColor,
              }}
              className="postcard-flip-face postcard-flip-back relative border-[1.5px] rounded-[20px] p-3.5 sm:p-4 shadow-[0_8px_24px_rgba(0,0,0,0.08)] transition-colors duration-200"
            >
              <div
                className="relative border p-4 sm:p-5 h-full flex flex-col justify-between text-left"
                style={{ borderColor: theme.innerBorderColor }}
              >
                <VintageCornerFlourishes />

                <div>
                  <div
                    className="flex items-center justify-between gap-2 pb-2 mb-3 border-b"
                    style={{ borderColor: theme.ruleColor }}
                  >
                    <div className="min-w-0">
                      <p
                        className="font-mono-index text-[9px] uppercase tracking-[0.14em]"
                        style={{ color: theme.kickerColor }}
                      >
                        Dari Gege
                      </p>
                      <h3
                        className="font-display font-bold text-lg leading-tight mt-0.5 truncate"
                        style={{ color: theme.textColor }}
                      >
                        Surat Buat {profileName}
                      </h3>
                    </div>
                    <StarAccent size={14} color={theme.textColor} className="shrink-0" />
                  </div>

                  <div
                    className="font-body text-xs leading-[1.7] whitespace-pre-line max-h-[210px] overflow-y-auto pr-1.5"
                    style={{ color: theme.textColor }}
                  >
                    {fullLetterText}
                  </div>
                </div>

                <div
                  className="mt-3 pt-2 border-t flex items-center justify-between gap-2"
                  style={{ borderColor: theme.ruleColor }}
                >
                  <span
                    className="text-[11px] italic"
                    style={{ color: theme.mutedColor }}
                  >
                    Dari: gw, Gege · {formattedDate}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setIsFlipped(false);
                    }}
                    className="font-mono-index text-[9px] uppercase tracking-[0.08em] cursor-pointer hover:underline"
                    style={{ color: theme.kickerColor }}
                  >
                    ← Depan
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Controls below postcard */}
      <div className="w-full max-w-[380px] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setIsFlipped((v) => !v);
              setDownloadSuccess(false);
            }}
            className="ds-btn-secondary w-full min-h-[46px] px-4 py-2.5 flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isFlipped ? 'Balik ke Depan' : 'Balik Baca Surat'}</span>
          </button>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadPostcard()}
            className="ds-btn-primary w-full min-h-[46px] px-4 py-2.5 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {downloading ? 'Nyiapin…' : 'Unduh Surat'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 pt-0.5">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setShowCustomizer((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-bold text-[#171717] hover:opacity-70 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showCustomizer ? 'Tutup gaya' : 'Atur gaya postcard'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playShutterSound();
              triggerPrintAnimation();
            }}
            className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-semibold text-[#A3A3A3] hover:text-[#171717] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ulangi animasi</span>
          </button>
        </div>

        {showCustomizer && (
          <div className="paper-sheet p-4 space-y-4 text-left">
            {availablePhotos.length > 1 && (
              <div>
                <p className="text-xs font-bold text-[#171717] mb-2">
                  Pilih foto di postcard
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {availablePhotos.map((item, idx) => {
                    const active = item.index === selectedPhotoIdx;
                    return (
                      <button
                        key={item.index}
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setSelectedPhotoIdx(item.index);
                          setDownloadSuccess(false);
                        }}
                        className={`relative aspect-square rounded-[12px] overflow-hidden border-2 transition-colors cursor-pointer ${
                          active ? 'border-[#171717] ring-2 ring-[#C8F55A]' : 'border-[#171717]/15 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={item.url}
                          alt={`Pilihan foto ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-bold text-[#171717] mb-2">
                Warna kertas postcard
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(POSTCARD_THEMES) as PostcardThemeKey[]).map((key) => {
                  const cfg = POSTCARD_THEMES[key];
                  const active = cardTheme === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setCardTheme(key);
                        setDownloadSuccess(false);
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-full border-[1.5px] text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'border-[#171717] bg-[#C8F55A] text-[#171717]'
                          : 'border-[#171717]/15 bg-[#F5F5F2] text-[#171717] hover:border-[#171717]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-[#171717]/40 shrink-0"
                        style={{ backgroundColor: cfg.swatchColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{cfg.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {activePhotoUrl && (
              <div>
                <p className="text-xs font-bold text-[#171717] mb-2">
                  Efek foto
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {PHOTO_FILTERS.map((f) => {
                    const active = photoFilter === f.key;
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setPhotoFilter(f.key);
                          setDownloadSuccess(false);
                        }}
                        className={`min-h-[34px] px-1.5 py-1 rounded-full border-[1.5px] text-[11px] font-bold transition-colors cursor-pointer truncate ${
                          active
                            ? 'border-[#171717] bg-[#171717] text-[#FFFFFF]'
                            : 'border-[#171717]/15 bg-[#F5F5F2] text-[#171717] hover:border-[#171717]'
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#171717] cursor-pointer pt-0.5">
              <input
                type="checkbox"
                checked={showPhotoCaption}
                onChange={(e) => {
                  setShowPhotoCaption(e.target.checked);
                  setDownloadSuccess(false);
                }}
                className="w-4 h-4 accent-[#171717]"
              />
              <span>Pakein caption tanggal di foto</span>
            </label>
          </div>
        )}

        {downloadSuccess && (
          <p
            role="status"
            className="text-center text-xs font-bold text-[#171717] bg-[#C8F55A]/45 border-[1.5px] border-[#171717] px-3 py-2 rounded-[12px] flex items-center justify-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Postcard udah kedownload yak!</span>
          </p>
        )}

        {downloadError && (
          <p
            role="alert"
            className="text-center text-xs font-bold text-[#171717] bg-[#FFE75C]/65 border-[1.5px] border-[#171717] px-3 py-2 rounded-[12px]"
          >
            {downloadError}
          </p>
        )}
      </div>
    </section>
  );
});
