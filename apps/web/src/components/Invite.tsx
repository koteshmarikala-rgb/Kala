import { Copy, Download, Share2 } from 'lucide-react';
import { encode } from 'uqr';
import type { TheatreCard } from '@kala/types';
import { track } from '@kala/analytics';
import { isSingleFile, sharedLink, useAct, useShare } from '../lib/api';
import { download, fit, font, POSTER, usePoster } from '../lib/poster';
import { Button, Dialog } from './ui';
import { Logo } from './Logo';

const W = 1240, H = 1754; // A4 at 150 dots an inch.

function draw(g: CanvasRenderingContext2D, logo: CanvasImageSource, name: string, link: string) {
  g.fillStyle = POSTER.indigo; g.fillRect(0, 0, W, H);
  g.drawImage(logo, 0, 0, W, W / 4);
  g.textAlign = 'center';
  const title = fit(g, name, W - 160, 2, 120), top = 480;
  g.fillStyle = POSTER.cream;
  title.lines.forEach((l, i) => g.fillText(l, W / 2, top + i * title.size * 1.08));
  let y = top + (title.lines.length - 1) * title.size * 1.08 + 80;
  g.fillStyle = POSTER.marigold; g.font = font(500, 46); g.fillText('Come on stage, or come to watch.', W / 2, y);
  y += 60;
  // The quiet border around the code is part of it: scanners need it.
  const box = Math.min(920, H - y - 190), left = (W - box) / 2, { data, size } = encode(link, { border: 4, ecc: 'M' }), cell = Math.floor(box / size), pad = (box - cell * size) / 2;
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(left, y, box, box, 36); g.fill();
  g.fillStyle = POSTER.indigo;
  data.forEach((row, r) => row.forEach((on, c) => { if (on) g.fillRect(left + pad + c * cell, y + pad + r * cell, cell, cell); }));
  g.fillStyle = POSTER.cream; g.font = font(600, 46); g.fillText('Scan with your phone’s camera to join', W / 2, y + box + 90);
}

/** A link to send, and a poster with the same link as a code to scan. */
export function Invite({ theatre: t, onClose }: { theatre: TheatreCard; onClose: () => void }) {
  const share = useShare(), { say } = useAct();
  const path = t.needsInvite ? `/theatres/${t.id}/join/${t.inviteCode}` : `/theatres/${t.id}`, link = sharedLink('theatre', path);
  const { canvas, logo, state, file } = usePoster((g, mark) => draw(g, mark, t.name, link), t.name + link);
  const save = async () => {
    if (isSingleFile) return say('The poster can be downloaded in the live app, not in this demo.');
    try { download(await file(`${t.name}-poster`)); track('share_link', { what: 'theatre', method: 'poster' }); } catch { say('The poster couldn’t be made. Take a screenshot instead.'); }
  };
  return (
    <Dialog title={`Invite people to ${t.name}`} onClose={onClose}>
      <div ref={logo} hidden><Logo /></div>
      <canvas ref={canvas} width={W} height={H} role="img" aria-label={`Poster for ${t.name} with a code to scan`} className="mx-auto block w-full max-w-72 rounded-xl" />
      <p className="mt-4 text-center text-muted">{isSingleFile ? 'In this demo the code opens the live KALA site.' : t.needsInvite ? 'Anyone with this code or link can join, so share it only with people you want here.' : 'Print it for a notice board, or let people scan it from your screen.'}</p>
      <div className="mt-5 grid gap-2">
        <Button onClick={() => share('theatre', path, t.name)}>{matchMedia('(pointer: coarse)').matches ? <><Share2 size={18} />Send the link</> : <><Copy size={18} />Copy the link</>}</Button>
        <Button look="quiet" disabled={state !== 'ready'} onClick={save}><Download size={18} />Download the poster</Button>
      </div>
    </Dialog>
  );
}
