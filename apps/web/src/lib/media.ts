import { KalaError, type FileKind } from '@kala/types';
import { checkBytes, checkFile, cleanGif } from '@kala/business-logic';

export interface Prepared { file: Blob; kind: FileKind; thumb: Blob | null; width: number; height: number; seconds?: number; previewUrl: string }

const toJpeg = (source: CanvasImageSource, w: number, h: number, max: number) => new Promise<Blob>((ok, no) => {
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(source, 0, 0, c.width, c.height);
  c.toBlob((b) => (b ? ok(b) : no(new Error('encode'))), 'image/jpeg', 0.84);
});

const unreadable = () => new KalaError('invalid', 'That file couldn’t be opened. It may be damaged.');

async function readImage(file: Blob) {
  // Honours the photo's rotation. Re-encoding also strips location data from the picture.
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw unreadable(); });
  return bmp;
}

const event = (el: HTMLMediaElement, name: string) => new Promise<void>((ok, no) => {
  const timer = setTimeout(() => no(unreadable()), 15000);
  el.addEventListener(name, () => { clearTimeout(timer); ok(); }, { once: true });
  el.addEventListener('error', () => { clearTimeout(timer); no(unreadable()); }, { once: true });
});

/** Checks a chosen file against KALA's limits and makes its preview. */
export async function prepare(file: File, onProgress?: (part: number) => void): Promise<Prepared> {
  const kind = checkFile(file);
  checkBytes(kind, new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (kind === 'audio') return { file: /mp4|m4a/.test(file.type) ? await (await import('./video')).cleanSound(file).catch(() => { throw unreadable(); }) : file, kind, thumb: null, width: 800, height: 800, previewUrl: URL.createObjectURL(file) };
  if (kind === 'image') {
    const bmp = await readImage(file), { width, height } = bmp;
    const thumb = await toJpeg(bmp, width, height, 900);
    // Animated GIFs would lose their movement if re-encoded.
    const full = file.type === 'image/gif' ? new Blob([cleanGif(new Uint8Array(await file.arrayBuffer())) as BlobPart], { type: 'image/gif' }) : await toJpeg(bmp, width, height, 2400);
    return { file: full, kind, thumb, width, height, previewUrl: URL.createObjectURL(full) };
  }
  await (await import('./video')).checkReadable(file).catch((e) => { if (e instanceof KalaError) throw e; }); // What else is wrong shows below.
  const previewUrl = URL.createObjectURL(file), v = document.createElement('video');
  try {
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    const loaded = event(v, 'loadeddata');
    v.src = previewUrl;
    await loaded;
    checkFile(file, v.duration);
    const seeked = event(v, 'seeked');
    v.currentTime = Math.min(1, v.duration / 3);
    await seeked;
    const thumb = await toJpeg(v, v.videoWidth, v.videoHeight, 900);
    const small = await (await import('./video')).shrink(file, v.duration, onProgress).catch((e) => { throw e instanceof KalaError ? e : unreadable(); });
    return { file: small, kind, thumb, width: v.videoWidth, height: v.videoHeight, seconds: v.duration, previewUrl };
  } catch (e) { URL.revokeObjectURL(previewUrl); throw e; }
}

export async function prepareAvatar(file: File): Promise<Blob> {
  if (checkFile(file) !== 'image') throw new KalaError('invalid', 'Choose an image for your photo.');
  const bmp = await readImage(file), s = Math.min(bmp.width, bmp.height);
  const square = await createImageBitmap(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s);
  return toJpeg(square, s, s, 400);
}
