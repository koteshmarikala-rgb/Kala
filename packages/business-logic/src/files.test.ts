import { expect, it } from 'vitest';
import { checkBytes, cleanGif, kindOfBytes } from './limits';

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
it('knows a file by its contents, not its name', () => {
  expect(kindOfBytes(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0))).toBe('image');
  expect(kindOfBytes(ascii('\x89PNG\r\n\x1a\n'))).toBe('image');
  expect(kindOfBytes(ascii('\0\0\0\x18ftypqt  '))).toBe('video');
  expect(kindOfBytes(ascii('\0\0\0\x18ftypM4A '))).toBe('audio');
  expect(kindOfBytes(ascii('RIFF\0\0\0\0WAVE'))).toBe('audio');
  for (const other of ['<!DOCTYPE html>', '<svg xmlns=""></svg>', 'MZ\x90', '%PDF-1.7', '']) expect(kindOfBytes(ascii(other))).toBeNull();
  expect(() => checkBytes('image', ascii('<script>alert(1)</script>'))).toThrow();
  expect(() => checkBytes('image', ascii('\0\0\0\x18ftypisom'))).toThrow();
});
it('takes hidden notes out of a GIF and keeps the picture and its loop', () => {
  const head = [...ascii('GIF89a'), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255], note = ascii('at 17.38,78.48');
  const loop = [0x21, 0xff, 11, ...ascii('NETSCAPE2.0'), 3, 1, 0, 0, 0], secret = [0x21, 0xfe, note.length, ...note, 0], xmp = [0x21, 0xff, 11, ...ascii('XMP DataXMP'), 4, ...ascii('home'), 0];
  const frame = [0x21, 0xf9, 4, 0, 10, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
  expect([...cleanGif(Uint8Array.from([...head, ...loop, ...secret, ...frame, ...xmp, ...frame, 0x3b]))]).toEqual([...head, ...loop, ...frame, ...frame, 0x3b]);
});
