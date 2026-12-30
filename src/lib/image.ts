export async function processImageFileToDataUrl(
  file: File,
  options: { maxDim?: number; squareCrop?: boolean; quality?: number } = {}
): Promise<string> {
  const maxDim = options.maxDim ?? 420;
  const squareCrop = options.squareCrop ?? false;
  const quality = options.quality ?? 0.86;

  if (!file.type.startsWith('image/')) {
    throw new Error('Filenya harus gambar yak.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gambarnya kaga kebaca nih.'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Ukuran gambarnya kaga valid nih.');
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browsernya belom support buat ngolah gambar nih.');
    }

    if (squareCrop) {
      const side = Math.min(srcW, srcH);
      const sx = (srcW - side) / 2;
      const sy = (srcH - side) / 2;
      const targetSize = Math.min(maxDim, side);
      canvas.width = targetSize;
      canvas.height = targetSize;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
    } else {
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.drawImage(img, 0, 0, targetW, targetH);
    }

    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
