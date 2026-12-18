export interface ShareCardPayload {
  gameName: string;
  challengeTitle: string;
  imageUrl: string;
  captionText: string;
  displayName: string;
  rank?: number | null;
  votesCount?: number | null;
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function generateCaptionShareCardBlob(
  payload: ShareCardPayload
): Promise<Blob | null> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Premium navy gradient backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#061024');
  bgGrad.addColorStop(0.55, '#0D1E40');
  bgGrad.addColorStop(1, '#09152E');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle gold top border accent
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, 0, width, 12);

  // Brand header
  ctx.fillStyle = '#FBBF24';
  ctx.font = '700 28px Poppins, system-ui, sans-serif';
  ctx.fillText('THEOPHILUX CONNECT', 72, 92);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 54px Poppins, system-ui, sans-serif';
  ctx.fillText(payload.gameName, 72, 154);

  if (payload.rank && payload.rank <= 3) {
    const medal = payload.rank === 1 ? '1ST PLACE WINNER' : payload.rank === 2 ? '2ND PLACE' : '3RD PLACE';
    ctx.fillStyle = '#F59E0B';
    ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(medal, 72, 200);
  } else {
    ctx.fillStyle = '#93C5FD';
    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(payload.challengeTitle.slice(0, 48), 72, 200);
  }

  // Image frame
  const imgX = 72;
  const imgY = 236;
  const imgW = width - 144;
  const imgH = 620;

  ctx.save();
  drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 32);
  ctx.clip();
  ctx.fillStyle = '#13264D';
  ctx.fillRect(imgX, imgY, imgW, imgH);

  try {
    const loadedImg = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image CORS or load failed'));
      el.src = payload.imageUrl;
    });

    const scale = Math.max(imgW / loadedImg.naturalWidth, imgH / loadedImg.naturalHeight);
    const drawW = loadedImg.naturalWidth * scale;
    const drawH = loadedImg.naturalHeight * scale;
    const dx = imgX + (imgW - drawW) / 2;
    const dy = imgY + (imgH - drawH) / 2;
    ctx.drawImage(loadedImg, dx, dy, drawW, drawH);
  } catch {
    ctx.fillStyle = '#1E3A6D';
    ctx.fillRect(imgX, imgY, imgW, imgH);
    ctx.fillStyle = '#FBBF24';
    ctx.font = '700 32px Poppins, system-ui, sans-serif';
    ctx.fillText(payload.challengeTitle.slice(0, 34), imgX + 44, imgY + imgH / 2);
  }
  ctx.restore();

  // Gold border around image frame
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, imgX, imgY, imgW, imgH, 32);
  ctx.stroke();

  // Caption card
  const boxY = 896;
  const boxH = 310;
  ctx.fillStyle = '#112347';
  drawRoundedRect(ctx, 72, boxY, imgW, boxH, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 38px "Plus Jakarta Sans", system-ui, sans-serif';
  const lines = wrapCanvasLines(ctx, `"${payload.captionText}"`, imgW - 88);
  lines.forEach((line, idx) => {
    ctx.fillText(line, 116, boxY + 86 + idx * 52);
  });

  // Member approved display name + vote count
  ctx.fillStyle = '#FBBF24';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  const metaParts = [`By ${payload.displayName}`];
  if (typeof payload.votesCount === 'number') {
    metaParts.push(`${payload.votesCount} ${payload.votesCount === 1 ? 'vote' : 'votes'}`);
  }
  ctx.fillText(metaParts.join(' · '), 116, boxY + boxH - 42);

  // Footer
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Play & vote on Theophilux Connect', 72, height - 62);

  return new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}
