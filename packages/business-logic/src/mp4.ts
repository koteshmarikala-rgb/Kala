import { KalaError } from '@kala/types';

interface Box { type: string; at: number; body: number; end: number }

/**
 * Blanks the hidden notes in an MP4, MOV or M4A, such as where it was made, without changing the picture or sound.
 * Works in place and keeps every position, so nothing else in the file has to be rewritten.
 * `h264` is true when the picture is in the format that every phone plays.
 */
export function cleanMp4(b: Uint8Array): { h264: boolean } {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const name = (at: number) => String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);
  const inside = (from: number, to: number): Box[] => {
    const all: Box[] = [];
    for (let at = from; at + 8 <= to;) {
      const short = v.getUint32(at), long = short === 1, size = long ? Number(v.getBigUint64(at + 8)) : short || to - at, body = at + (long ? 16 : 8);
      if (size < body - at || at + size > to) break; // Padding or damage.
      all.push({ type: name(at + 4), at, body, end: at + size });
      at += size;
    }
    return all;
  };
  const blank = (x: Box) => { b.set([0x66, 0x72, 0x65, 0x65], x.at + 4); b.fill(0, x.body, x.end); }; // "free" means unused space.
  const notes = (xs: Box[]) => xs.filter((x) => ['udta', 'meta', 'uuid'].includes(x.type)).forEach(blank);
  const find = (x: Box | undefined, ...path: string[]): Box | undefined => path.reduce<Box | undefined>((y, t) => y && inside(y.body, y.end).find((z) => z.type === t), x);

  const top = inside(0, b.length), moov = top.find((x) => x.type === 'moov');
  if (!moov) throw new KalaError('invalid', 'That file couldn’t be opened. It may be damaged.');
  notes(top);
  const parts = inside(moov.body, moov.end);
  let h264 = false;
  for (const trak of parts.filter((x) => x.type === 'trak')) {
    const hdlr = find(trak, 'mdia', 'hdlr'), kind = hdlr ? name(hdlr.body + 8) : '', stbl = find(trak, 'mdia', 'minf', 'stbl');
    if (kind === 'vide') { const stsd = find(stbl, 'stsd'); h264 ||= !!stsd && /^avc[13]$/.test(name(stsd.body + 12)); }
    if (['vide', 'soun', 'tmcd'].includes(kind)) { notes(inside(trak.body, trak.end)); continue; }
    // Some phones note the place again and again beside the picture, as a track of its own.
    const sizes = find(stbl, 'stsz'), runs = find(stbl, 'stsc'), where = find(stbl, 'stco') ?? find(stbl, 'co64');
    if (sizes && runs && where) {
      const same = v.getUint32(sizes.body + 4), count = v.getUint32(sizes.body + 8), chunks = v.getUint32(where.body + 4), steps = v.getUint32(runs.body + 4);
      for (let chunk = 0, sample = 0, step = 0; chunk < chunks && sample < count; chunk++) {
        while (step + 1 < steps && v.getUint32(runs.body + 8 + (step + 1) * 12) <= chunk + 1) step++;
        const from = where.type === 'stco' ? v.getUint32(where.body + 8 + chunk * 4) : Number(v.getBigUint64(where.body + 8 + chunk * 8));
        let to = from;
        for (let left = v.getUint32(runs.body + 12 + step * 12); left > 0 && sample < count; left--, sample++) to += same || v.getUint32(sizes.body + 12 + sample * 4);
        b.fill(0, from, to);
      }
    }
    blank(trak);
  }
  notes(parts);
  return { h264 };
}
