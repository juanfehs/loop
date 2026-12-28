/** Tarjeta de récord 1080×1350 para compartir (Web Share API o descarga). */
export async function prCardBlob(opts: {
  exercise: string;
  load: string;
  detail: string;
  date: string;
  week: number | string;
}): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const g = c.getContext('2d')!;
  await document.fonts?.ready;
  g.fillStyle = '#0A0F1A';
  g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = '#13233F';
  g.fillRect(0, 0, 1080, 300);
  g.fillStyle = '#C4622D';
  g.fillRect(0, 300, 1080, 14);
  const font = (w: number, s: number) => `${w} ${s}px "Inter Variable", system-ui, sans-serif`;
  g.fillStyle = '#94A3B8';
  g.font = font(600, 40);
  g.fillText('LOOP', 80, 120);
  g.fillStyle = '#E8ECF3';
  g.font = font(800, 96);
  g.fillText('Nuevo récord', 80, 230);
  g.fillStyle = '#E07A45';
  g.font = font(700, 64);
  wrap(g, opts.exercise, 80, 470, 920, 76);
  g.fillStyle = '#E8ECF3';
  g.font = font(800, 200);
  g.fillText(opts.load, 80, 800);
  g.fillStyle = '#94A3B8';
  g.font = font(500, 48);
  g.fillText(opts.detail, 80, 900);
  g.fillText(`${opts.date} · Semana ${opts.week}`, 80, 980);
  // anillo
  g.strokeStyle = '#C4622D';
  g.lineWidth = 28;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(900, 1180, 90, -1.1, 4.4);
  g.stroke();
  return new Promise((res) => c.toBlob((b) => res(b!), 'image/png'));
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > max && line) {
      g.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = t;
  }
  g.fillText(line, x, y);
}

/** Abre el menú de compartir del teléfono; donde no existe, descarga la imagen. */
export async function shareOrDownload(
  blob: Blob,
  filename: string,
  title?: string,
): Promise<'shared' | 'cancelled' | 'saved'> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], ...(title ? { title } : {}) });
      return 'shared';
    } catch (e) {
      // Cerrar el menú no pide una descarga.
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'saved';
}
