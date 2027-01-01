import { Copy, Download, Share2 } from 'lucide-react';
import { AI_LABELS, type WorkCard } from '@kala/types';
import { credit } from '@kala/business-logic';
import { track } from '@kala/analytics';
import { isSingleFile, sharedLink, useAct, useShare } from '../lib/api';
import { download, fit, font, picture, POSTER, usePoster } from '../lib/poster';
import { Button, Dialog } from './ui';
import { Logo } from './Logo';

const W = 1080, H = 1920; // The shape of a WhatsApp status and an Instagram story.
const EDGE = 80, TOP = 350, ROOM = 960; // Where the work hangs.

async function draw(g: CanvasRenderingContext2D, logo: CanvasImageSource, w: WorkCard) {
  g.fillStyle = POSTER.indigo; g.fillRect(0, 0, W, H);
  g.drawImage(logo, 0, 0, W, W / 4);
  g.textAlign = 'left';
  let bottom = TOP + ROOM;
  if (w.thumbUrl) {
    const image = await picture(w.thumbUrl), scale = Math.min((W - EDGE * 2) / image.width, ROOM / image.height), wide = image.width * scale, tall = image.height * scale;
    // A short picture moves down a little, so that the gap is shared above and below it.
    const top = TOP + (ROOM - tall) / 2;
    g.save(); g.beginPath(); g.roundRect((W - wide) / 2, top, wide, tall, 12); g.clip(); g.drawImage(image, (W - wide) / 2, top, wide, tall); g.restore();
  } else {
    const words = w.mediaKind === 'text';
    g.fillStyle = words ? POSTER.cream : POSTER.teal; g.beginPath(); g.roundRect(EDGE, TOP, W - EDGE * 2, ROOM, 12); g.fill();
    const t = fit(g, words ? w.body.trim().split('\n').slice(0, 9).join('\n') : w.title, W - EDGE * 2 - 140, words ? 11 : 4, words ? 64 : 120), step = t.size * 1.25;
    g.fillStyle = words ? POSTER.indigo : POSTER.cream;
    t.lines.forEach((l, i) => g.fillText(l, EDGE + 70, TOP + (ROOM - t.lines.length * step) / 2 + t.size + i * step));
  }
  bottom += 105;
  const title = fit(g, w.title, W - EDGE * 2, 2, 72, 44);
  g.fillStyle = POSTER.cream; title.lines.forEach((l, i) => g.fillText(l, EDGE, bottom + i * title.size * 1.1));
  bottom += (title.lines.length - 1) * title.size * 1.1 + 62;
  const by = fit(g, `by ${credit(w)}${w.ai ? `. ${AI_LABELS[w.ai]}` : ''}`, W - EDGE * 2, 1, 44, 30); g.font = font(400, by.size); g.fillText(by.lines[0]!, EDGE, bottom);
  if (w.challenge) {
    const c = fit(g, `My answer to “${w.challenge.title}”`, W - EDGE * 2, 2, 50, 36);
    g.fillStyle = POSTER.marigold; c.lines.forEach((l, i) => g.fillText(l, EDGE, bottom + 85 + i * c.size * 1.15));
  }
  g.fillStyle = POSTER.cream; g.font = font(500, 38); g.fillText(`See it on KALA: ${isSingleFile ? 'kala-dusky.vercel.app' : window.location.host}`, EDGE, H - 80);
}

/** A picture of someone's own work, ready for WhatsApp or Instagram. */
export function ShareCard({ work: w, onClose }: { work: WorkCard; onClose: () => void }) {
  const share = useShare(), { say } = useAct(), path = `/w/${w.id}`, phone = matchMedia('(pointer: coarse)').matches;
  const { canvas, logo, state, file } = usePoster((g, mark) => draw(g, mark, w), w.id);
  const send = async () => {
    if (isSingleFile) return say('The card can be sent or saved in the live app, not in this demo.');
    let card: File;
    try { card = await file(w.title); } catch { return say('The card couldn’t be made. Send the link instead.'); }
    if (phone && navigator.canShare?.({ files: [card] })) {
      try { await navigator.share({ files: [card], text: `${w.challenge ? `My answer to “${w.challenge.title}” on KALA` : `“${w.title}” on KALA`}: ${sharedLink('work', path)}` }); track('share_link', { what: 'work', method: 'card' }); } catch { /* closed without sharing */ }
    } else { download(card); track('share_link', { what: 'work', method: 'card' }); }
  };
  return (
    <Dialog title="Show people what you made" onClose={onClose}>
      <div ref={logo} hidden><Logo /></div>
      {state === 'failed' ? <p className="rounded-xl bg-green-soft p-5">The card couldn’t be made this time. You can still send the link.</p>
        : <canvas ref={canvas} width={W} height={H} role="img" aria-label={`A card showing “${w.title}”`} className="mx-auto block w-full max-w-60 rounded-xl" />}
      <p className="mt-4 text-center text-muted">Sized for a WhatsApp status or an Instagram story. {w.challenge && 'Friends who join KALA can vote for it.'}</p>
      <div className="mt-5 grid gap-2">
        {state !== 'failed' && <Button disabled={state !== 'ready'} onClick={send}>{phone ? <><Share2 size={18} />Share the card</> : <><Download size={18} />Download the card</>}</Button>}
        <Button look="quiet" onClick={() => share('work', path, w.title)}><Copy size={18} />{phone ? 'Send the link' : 'Copy the link'}</Button>
      </div>
    </Dialog>
  );
}
