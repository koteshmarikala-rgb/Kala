import { expect, it } from 'vitest';
import { cleanMp4 } from './mp4';

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const u32 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const box = (type: string, ...body: number[][]) => { const all = body.flat(); return [...u32(all.length + 8), ...ascii(type), ...all]; };
const PLACE = '+17.3850+078.4867/';
const track = (kind: string, format: string, chunks: number[], size: number, each = 1) => box('trak', box('mdia',
  box('hdlr', u32(0), u32(0), ascii(kind), u32(0)),
  box('minf', box('stbl', box('stsd', u32(0), u32(1), box(format, u32(0))), box('stsz', u32(0), u32(size), u32(chunks.length * each)), box('stsc', u32(0), u32(1), u32(1), u32(each), u32(1)), box('stco', u32(0), u32(chunks.length), ...chunks.map(u32))))),
  box('udta', ascii(PLACE)));
/** Picture, place, picture, place: as phones write them, one after the other. */
const film = (format = 'avc1', places = true) => {
  const head = box('ftyp', ascii('isom'), u32(0)), at = head.length + 8;
  const mdat = box('mdat', ascii('PICTURE-1'), ascii(places ? PLACE : 'x'.repeat(18)), ascii('PICTURE-2'), ascii(places ? PLACE : 'x'.repeat(18)));
  return Uint8Array.from([...head, ...mdat, ...box('moov', box('mvhd', u32(0)), track('vide', format, [at, at + 27], 9), ...(places ? [track('meta', 'mebx', [at + 9, at + 36], 9, 2)] : []), box('udta', box('\xa9xyz', ascii(PLACE))), box('meta', ascii(PLACE))), ...box('uuid', ascii(PLACE))]);
};
const words = (b: Uint8Array) => String.fromCharCode(...b);

it('blanks every note of where a video was made, and leaves the picture where it was', () => {
  const b = film(), before = words(b);
  expect(before.split(PLACE).length - 1).toBe(7);
  expect(cleanMp4(b)).toEqual({ h264: true });
  const after = words(b);
  expect(after).not.toContain('17.38');
  expect(after.length).toBe(before.length);
  for (const x of ['PICTURE-1', 'PICTURE-2', 'stbl', 'avc1']) expect(after.indexOf(x)).toBe(before.indexOf(x));
});
it('knows the format every phone plays', () => { expect(cleanMp4(film('hvc1', false)).h264).toBe(false); });
it('refuses a file without its contents list', () => { expect(() => cleanMp4(Uint8Array.from(box('ftyp', ascii('isom'))))).toThrow(); });
