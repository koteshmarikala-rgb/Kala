import { useEffect, useRef, useState } from 'react';

export const POSTER = { indigo: '#231b52', cream: '#fff3df', marigold: '#f6b022', vermilion: '#e5432d', teal: '#0b7f7a' };
export const font = (weight: number, size: number) => `${weight} ${size}px "Manrope Variable", "Noto Sans Telugu Variable", "Noto Sans Devanagari Variable", sans-serif`;
const titleFont = (size: number) => `400 ${size}px "Tiro Telugu", "Tiro Devanagari Hindi", Georgia, serif`;

/** The name across the top, with room around its tiles. */
export const drawLogo = (g: CanvasRenderingContext2D, logo: CanvasImageSource, page: number, edge = 80) => g.drawImage(logo, edge, edge, page - edge * 2, (page - edge * 2) / 4.24);

/** Breaks text into lines, shrinking it until it fits the space. */
export function fit(g: CanvasRenderingContext2D, text: string, width: number, most: number, from: number, least = 40, face = titleFont) {
  for (let size = from; ; size -= 4) {
    g.font = face(size);
    const lines = text.split('\n').flatMap((row) => {
      const out: string[] = [''];
      for (const word of row.split(/\s+/)) {
        const longer = out.at(-1) ? `${out.at(-1)} ${word}` : word;
        if (!out.at(-1) || g.measureText(longer).width <= width) out[out.length - 1] = longer; else out.push(word);
      }
      return out;
    });
    if (lines.length <= most && lines.every((l) => g.measureText(l).width <= width)) return { size, lines };
    if (size - 4 < least) return { size, lines: lines.length > most ? [...lines.slice(0, most - 1), `${lines[most - 1]!.slice(0, -1)}…`] : lines };
  }
}

export const picture = (src: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image();
  i.crossOrigin = 'anonymous'; // Without this, a canvas holding someone's work can't be saved.
  i.onload = () => ok(i); i.onerror = () => no(new Error('The picture didn’t load.'));
  // The page may have kept a copy fetched without permission to reuse it, so ask for a fresh one.
  i.src = src.startsWith('http') ? `${src}${src.includes('?') ? '&' : '?'}card=1` : src;
});

/** Draws a picture on a canvas, with the logo at hand. Give the hidden element that holds a <Logo /> as `logo`, and everything people wrote that is drawn as `words`. */
export function usePoster(paint: (g: CanvasRenderingContext2D, logo: HTMLImageElement) => void | Promise<void>, key: string, words: string) {
  const canvas = useRef<HTMLCanvasElement>(null), logo = useRef<HTMLDivElement>(null), latest = useRef(paint);
  const [state, setState] = useState<'drawing' | 'ready' | 'failed'>('drawing');
  latest.current = paint;
  useEffect(() => {
    let gone = false;
    (async () => {
      const svg = logo.current!.querySelector('svg')!.cloneNode(true) as SVGElement;
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', '1272'); svg.setAttribute('height', '300');
      // Each script's letters are a file of their own, fetched only for words that need them.
      await Promise.all([titleFont(40), ...[400, 500, 600].map((w) => font(w, 40))].map((f) => document.fonts.load(f, `Kala ${words}`))).catch(() => {});
      const mark = await picture(`data:image/svg+xml,${encodeURIComponent(svg.outerHTML)}`);
      if (gone) return;
      await latest.current(canvas.current!.getContext('2d')!, mark);
      if (!gone) setState('ready');
    })().catch(() => { if (!gone) setState('failed'); });
    return () => { gone = true; };
  }, [key]);
  const file = (name: string) => new Promise<File>((ok, no) => {
    try { canvas.current!.toBlob((b) => (b ? ok(new File([b], `${name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'kala'}.png`, { type: 'image/png' })) : no(new Error()))); } catch (e) { no(e); }
  });
  return { canvas, logo, state, file };
}

export function download(file: File) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
