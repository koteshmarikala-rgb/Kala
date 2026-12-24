import { useEffect, useRef } from 'react';
import { Copy, Download, Share2 } from 'lucide-react';
import { encode } from 'uqr';
import type { TheatreCard } from '@kala/types';
import { track } from '@kala/analytics';
import { isSingleFile, sharedLink, useAct, useShare } from '../lib/api';
import { Button, Dialog } from './ui';
import { Logo } from './Logo';

const W = 1240, H = 1754; // A4 at 150 dots an inch.
const INDIGO = '#231b52', CREAM = '#fff3df', MARIGOLD = '#f6b022';

/** Breaks text into lines, shrinking it until it fits the space. */
function fit(g: CanvasRenderingContext2D, text: string, width: number, lines: number, from: number) {
  for (let size = from; ; size -= 6) {
    g.font = `600 ${size}px "DM Sans Variable", sans-serif`;
    const out: string[] = [];
    for (const word of text.split(/\s+/)) {
      const longer = out.length ? `${out.at(-1)} ${word}` : word;
      if (out.length && g.measureText(longer).width <= width) out[out.length - 1] = longer; else out.push(word);
    }
    if (size <= 40 || (out.length <= lines && out.every((l) => g.measureText(l).width <= width))) return { size, lines: out };
  }
}

function draw(canvas: HTMLCanvasElement, logo: CanvasImageSource, name: string, link: string) {
  const g = canvas.getContext('2d')!;
  g.fillStyle = INDIGO; g.fillRect(0, 0, W, H);
  g.drawImage(logo, 0, 0, W, W / 4);
  g.textAlign = 'center'; g.fillStyle = CREAM;
  const title = fit(g, name, W - 160, 2, 120), top = 480;
  title.lines.forEach((l, i) => g.fillText(l, W / 2, top + i * title.size * 1.08));
  let y = top + (title.lines.length - 1) * title.size * 1.08 + 80;
  g.fillStyle = MARIGOLD; g.font = '500 46px "DM Sans Variable", sans-serif'; g.fillText('Come on stage, or come to watch.', W / 2, y);
  y += 60;
  // The quiet border around the code is part of it: scanners need it.
  const box = Math.min(920, H - y - 190), left = (W - box) / 2, { data, size } = encode(link, { border: 4, ecc: 'M' }), cell = Math.floor(box / size), pad = (box - cell * size) / 2;
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(left, y, box, box, 36); g.fill();
  g.fillStyle = INDIGO;
  data.forEach((row, r) => row.forEach((on, c) => { if (on) g.fillRect(left + pad + c * cell, y + pad + r * cell, cell, cell); }));
  g.fillStyle = CREAM; g.font = '600 46px "DM Sans Variable", sans-serif'; g.fillText('Scan with your phone’s camera to join', W / 2, y + box + 90);
}

/** A link to send, and a poster with the same link as a code to scan. */
export function Invite({ theatre: t, onClose }: { theatre: TheatreCard; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), logo = useRef<HTMLDivElement>(null), share = useShare(), { say } = useAct();
  const path = t.needsInvite ? `/theatres/${t.id}/join/${t.inviteCode}` : `/theatres/${t.id}`, link = sharedLink('theatre', path);
  useEffect(() => {
    const svg = logo.current!.querySelector('svg')!.cloneNode(true) as SVGElement;
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', String(W)); svg.setAttribute('height', String(W / 4));
    const picture = new Image();
    picture.onload = async () => { await document.fonts.load('600 40px "DM Sans Variable"').catch(() => {}); if (canvas.current) draw(canvas.current, picture, t.name, link); };
    picture.src = `data:image/svg+xml,${encodeURIComponent(svg.outerHTML)}`;
  }, [t.name, link]);
  const download = () => canvas.current!.toBlob((blob) => {
    if (!blob) return say('The poster couldn’t be made. Take a screenshot instead.');
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${t.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-poster.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    track('share_link', { what: 'theatre', method: 'poster' });
  });
  return (
    <Dialog title={`Invite people to ${t.name}`} onClose={onClose}>
      <div ref={logo} hidden><Logo /></div>
      <canvas ref={canvas} width={W} height={H} role="img" aria-label={`Poster for ${t.name} with a code to scan`} className="mx-auto block w-full max-w-72 rounded-xl" />
      <p className="mt-4 text-center text-muted">{isSingleFile ? 'In this demo the code opens the live KALA site.' : t.needsInvite ? 'Anyone with this code or link can join, so share it only with people you want here.' : 'Print it for a notice board, or let people scan it from your screen.'}</p>
      <div className="mt-5 grid gap-2">
        <Button onClick={() => share('theatre', path, t.name)}>{matchMedia('(pointer: coarse)').matches ? <><Share2 size={18} />Send the link</> : <><Copy size={18} />Copy the link</>}</Button>
        <Button look="quiet" onClick={download}><Download size={18} />Download the poster</Button>
      </div>
    </Dialog>
  );
}
