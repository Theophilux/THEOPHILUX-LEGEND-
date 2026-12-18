import { getDataSaverEnabled } from './config';

function getPhotoBudget() {
  const dataSaver = getDataSaverEnabled();
  return {
    maxBytes: dataSaver ? 300 * 1024 : 400 * 1024,
    maxWidth: dataSaver ? 1080 : 1280,
    avatarMaxBytes: dataSaver ? 260 * 1024 : 380 * 1024,
  };
}

export interface CropParams {
  zoom: number;
  offsetX: number; // -1 to 1 normalized pan
  offsetY: number; // -1 to 1 normalized pan
}

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'heic',
  'heif',
  'avif',
  'bmp',
]);

const VIDEO_EXTENSIONS = new Set([
  'mp4',
  'm4v',
  'webm',
  'mov',
  'qt',
  '3gp',
  'mkv',
]);

function getFileExt(name?: string): string {
  if (!name) return '';
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase().trim() : '';
}

export function isImageFile(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('image/')) return true;
  return IMAGE_EXTENSIONS.has(getFileExt(file.name));
}

export function isVideoFile(file: File): boolean {
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('video/')) return true;
  return VIDEO_EXTENSIONS.has(getFileExt(file.name));
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new Error('Selected image appears empty or corrupted.'));
        return;
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error('Could not read the selected image.'));
    img.src = src;
  });
}

export async function readFileAsObjectOrDataUrl(file: File): Promise<{
  src: string;
  revoke: () => void;
}> {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(file);
    try {
      await loadImageElement(objectUrl);
      return {
        src: objectUrl,
        revoke: () => URL.revokeObjectURL(objectUrl),
      };
    } catch {
      URL.revokeObjectURL(objectUrl);
    }
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  return {
    src: dataUrl,
    revoke: () => {},
  };
}

export async function cropAndCompressSquareAvatar(
  imageSrc: string,
  crop: CropParams = { zoom: 1, offsetX: 0, offsetY: 0 }
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);
  const { avatarMaxBytes } = getPhotoBudget();

  const minSide = Math.min(img.naturalWidth, img.naturalHeight);
  const cropSide = minSide / Math.max(1, crop.zoom);

  const maxOffsetX = (img.naturalWidth - cropSide) / 2;
  const maxOffsetY = (img.naturalHeight - cropSide) / 2;

  const sx = Math.max(
    0,
    Math.min(img.naturalWidth - cropSide, (img.naturalWidth - cropSide) / 2 - crop.offsetX * maxOffsetX)
  );
  const sy = Math.max(
    0,
    Math.min(img.naturalHeight - cropSide, (img.naturalHeight - cropSide) / 2 - crop.offsetY * maxOffsetY)
  );

  const dimensions = [720, 560, 420];
  const qualities = [0.88, 0.78, 0.68, 0.56];

  for (const size of dimensions) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not supported on this browser.');
    }

    ctx.fillStyle = '#0B0B12';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, size, size);

    for (const quality of qualities) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
      );
      if (blob && blob.size <= avatarMaxBytes) {
        const previewUrl = URL.createObjectURL(blob);
        return { blob, previewUrl };
      }
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 320;
  fallbackCanvas.height = 320;
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, 320, 320);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.5)
  );

  if (!fallbackBlob) {
    throw new Error('Failed to compress avatar image.');
  }

  return {
    blob: fallbackBlob,
    previewUrl: URL.createObjectURL(fallbackBlob),
  };
}

export async function cropAndCompressPostImage(
  imageSrc: string,
  crop: CropParams = { zoom: 1, offsetX: 0, offsetY: 0 }
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);

  // Target aspect ratio 4:5 (width / height = 0.8)
  const targetRatio = 4 / 5;
  const naturalRatio = img.naturalWidth / img.naturalHeight;

  let baseCropW: number;
  let baseCropH: number;
  if (naturalRatio > targetRatio) {
    baseCropH = img.naturalHeight;
    baseCropW = baseCropH * targetRatio;
  } else {
    baseCropW = img.naturalWidth;
    baseCropH = baseCropW / targetRatio;
  }

  const cropW = baseCropW / Math.max(1, crop.zoom);
  const cropH = baseCropH / Math.max(1, crop.zoom);

  const maxOffsetX = (img.naturalWidth - cropW) / 2;
  const maxOffsetY = (img.naturalHeight - cropH) / 2;

  const sx = Math.max(
    0,
    Math.min(img.naturalWidth - cropW, (img.naturalWidth - cropW) / 2 - crop.offsetX * maxOffsetX)
  );
  const sy = Math.max(
    0,
    Math.min(img.naturalHeight - cropH, (img.naturalHeight - cropH) / 2 - crop.offsetY * maxOffsetY)
  );

  const { maxBytes, maxWidth } = getPhotoBudget();
  const widths = maxWidth <= 1080 ? [1080, 860, 680] : [1080, 900, 720];
  const qualities = [0.76, 0.7, 0.62, 0.52];

  for (const width of widths) {
    const height = Math.round(width / targetRatio);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not supported on this browser.');

    ctx.fillStyle = '#0B0B12';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, width, height);

    for (const quality of qualities) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
      );
      if (blob && blob.size <= maxBytes) {
        return { blob, previewUrl: URL.createObjectURL(blob) };
      }
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 640;
  fallbackCanvas.height = 800;
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, sx, sy, cropW, cropH, 0, 0, 640, 800);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.55)
  );
  if (!fallbackBlob) throw new Error('Failed to compress post image.');

  return { blob: fallbackBlob, previewUrl: URL.createObjectURL(fallbackBlob) };
}

export async function compressStoryImage(
  imageSrc: string
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);
  const { maxBytes, maxWidth } = getPhotoBudget();
  const targetMaxW = Math.min(1080, maxWidth);
  const maxHeight = getDataSaverEnabled() ? 1620 : 1920;

  const scale = Math.min(1, targetMaxW / img.naturalWidth, maxHeight / img.naturalHeight);
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const qualities = [0.76, 0.7, 0.6, 0.5];
  for (const quality of qualities) {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not supported on this browser.');

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
    );
    if (blob && blob.size <= maxBytes) {
      return { blob, previewUrl: URL.createObjectURL(blob) };
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = Math.round(targetW * 0.75);
  fallbackCanvas.height = Math.round(targetH * 0.75);
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.5)
  );
  if (!fallbackBlob) throw new Error('Failed to compress story image.');

  return { blob: fallbackBlob, previewUrl: URL.createObjectURL(fallbackBlob) };
}

export async function compressChatImage(
  imageSrc: string
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);
  const { maxBytes, maxWidth } = getPhotoBudget();
  const scale = Math.min(1, maxWidth / Math.max(img.naturalWidth, img.naturalHeight));
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const qualities = [0.75, 0.7, 0.6, 0.5];
  for (const quality of qualities) {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not supported on this browser.');

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
    );
    if (blob && blob.size <= maxBytes) {
      return { blob, previewUrl: URL.createObjectURL(blob) };
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = Math.max(1, Math.round(targetW * 0.7));
  fallbackCanvas.height = Math.max(1, Math.round(targetH * 0.7));
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.5)
  );
  if (!fallbackBlob) throw new Error('Failed to compress chat image.');

  return { blob: fallbackBlob, previewUrl: URL.createObjectURL(fallbackBlob) };
}

export async function compressClassCover(
  imageSrc: string
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);
  const targetRatio = 16 / 9;
  const naturalRatio = img.naturalWidth / img.naturalHeight;

  let cropW = img.naturalWidth;
  let cropH = img.naturalHeight;
  if (naturalRatio > targetRatio) {
    cropW = img.naturalHeight * targetRatio;
  } else {
    cropH = img.naturalWidth / targetRatio;
  }

  const sx = (img.naturalWidth - cropW) / 2;
  const sy = (img.naturalHeight - cropH) / 2;

  const { maxBytes, maxWidth } = getPhotoBudget();
  const widths = maxWidth <= 1080 ? [1080, 860] : [1200, 960];
  const qualities = [0.76, 0.7, 0.6];
  for (const width of widths) {
    const height = Math.round(width / targetRatio);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not supported on this browser.');

    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, width, height);
    for (const quality of qualities) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
      );
      if (blob && blob.size <= maxBytes) {
        return { blob, previewUrl: URL.createObjectURL(blob) };
      }
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 800;
  fallbackCanvas.height = 450;
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, sx, sy, cropW, cropH, 0, 0, 800, 450);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.52)
  );
  if (!fallbackBlob) throw new Error('Failed to compress cover image.');

  return { blob: fallbackBlob, previewUrl: URL.createObjectURL(fallbackBlob) };
}

export async function compressProofImage(
  imageSrc: string
): Promise<{ blob: Blob; previewUrl: string }> {
  const img = await loadImageElement(imageSrc);
  const { maxBytes, maxWidth } = getPhotoBudget();
  const scale = Math.min(1, maxWidth / Math.max(img.naturalWidth, img.naturalHeight));
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const qualities = [0.76, 0.7, 0.6, 0.52];
  for (const quality of qualities) {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not supported on this browser.');

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
    );
    if (blob && blob.size <= maxBytes) {
      return { blob, previewUrl: URL.createObjectURL(blob) };
    }
  }

  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = Math.max(1, Math.round(targetW * 0.72));
  fallbackCanvas.height = Math.max(1, Math.round(targetH * 0.72));
  const fCtx = fallbackCanvas.getContext('2d');
  if (!fCtx) throw new Error('Image processing failed.');
  fCtx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height);

  const fallbackBlob = await new Promise<Blob | null>((resolve) =>
    fallbackCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.52)
  );
  if (!fallbackBlob) throw new Error('Failed to compress proof image.');

  return { blob: fallbackBlob, previewUrl: URL.createObjectURL(fallbackBlob) };
}

export async function compressCanvasToBudget(canvas: HTMLCanvasElement): Promise<Blob> {
  const { maxBytes } = getPhotoBudget();
  const qualities = [0.76, 0.7, 0.6, 0.5];
  for (const q of qualities) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((res) => resolve(res), 'image/jpeg', q)
    );
    if (blob && blob.size <= maxBytes) return blob;
  }
  const scaled = document.createElement('canvas');
  scaled.width = Math.max(1, Math.round(canvas.width * 0.75));
  scaled.height = Math.max(1, Math.round(canvas.height * 0.75));
  const sCtx = scaled.getContext('2d');
  if (sCtx) {
    sCtx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
    const b = await new Promise<Blob | null>((resolve) =>
      scaled.toBlob((res) => resolve(res), 'image/jpeg', 0.55)
    );
    if (b) return b;
  }
  const last = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((res) => resolve(res), 'image/jpeg', 0.45)
  );
  if (!last) throw new Error('Could not compress image.');
  return last;
}

export function getInitials(name?: string | null): string {
  const safeName = typeof name === 'string' ? name : '';
  const parts = safeName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'TC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export async function createFallbackVideoPoster(): Promise<{
  blob: Blob;
  previewUrl: string;
}> {
  const width = 540;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not generate video poster.');
  }

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#1B1033');
  grad.addColorStop(0.55, '#131320');
  grad.addColorStop(1, '#261028');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle centered play icon
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 54, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 14, height / 2 - 22);
  ctx.lineTo(width / 2 + 24, height / 2);
  ctx.lineTo(width / 2 - 14, height / 2 + 22);
  ctx.closePath();
  ctx.fill();

  const blob = await compressCanvasToBudget(canvas);
  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
  };
}

export async function captureVideoThumbnail(
  file: File
): Promise<{ blob: Blob; previewUrl: string; duration: number }> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  try {
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;
    if (typeof video.load === 'function') {
      video.load();
    }

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const done = (err?: Error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        video.onloadeddata = null;
        video.oncanplay = null;
        video.onloadedmetadata = null;
        video.onerror = null;
        if (err) reject(err);
        else resolve();
      };

      const timer = window.setTimeout(() => {
        if (video.readyState >= 1 || Number.isFinite(video.duration)) {
          done();
        } else {
          done(new Error('Video preview timed out.'));
        }
      }, 4500);

      video.onloadeddata = () => done();
      video.oncanplay = () => done();
      video.onloadedmetadata = () => {
        // Give the browser a brief moment for first frame; otherwise proceed with metadata
        window.setTimeout(() => done(), 450);
      };
      video.onerror = () => done(new Error('Could not decode video preview.'));
    });

    const duration =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;

    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      const fallback = await createFallbackVideoPoster();
      return { ...fallback, duration };
    }

    // Seek to 0.3s or midpoint if shorter to avoid black first frames
    const seekTime = duration > 0.6 ? 0.3 : Math.max(0, duration / 2);
    if (seekTime > 0) {
      await new Promise<void>((resolve) => {
        let seekDone = false;
        const finishSeek = () => {
          if (seekDone) return;
          seekDone = true;
          video.onseeked = null;
          resolve();
        };
        video.onseeked = finishSeek;
        try {
          video.currentTime = seekTime;
        } catch {
          finishSeek();
        }
        window.setTimeout(finishSeek, 700);
      });
    }

    const width = video.videoWidth || 720;
    const height = video.videoHeight || 900;
    const scale = Math.min(1, 720 / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const fallback = await createFallbackVideoPoster();
      return { ...fallback, duration };
    }
    ctx.fillStyle = '#0B0B12';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(video, 0, 0, targetW, targetH);

    const blob = await compressCanvasToBudget(canvas);
    return {
      blob,
      previewUrl: URL.createObjectURL(blob),
      duration,
    };
  } finally {
    video.removeAttribute('src');
    URL.revokeObjectURL(objectUrl);
  }
}

