import { KalaError } from '@kala/types';
import { VIDEO_TARGET_BYTES } from '@kala/business-logic';
import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, getFirstEncodableAudioCodec, getFirstEncodableVideoCodec, Input, Mp4OutputFormat, Output } from 'mediabunny';

const LONGEST = 1280, SOUND = 96_000;
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

async function convert(file: Blob, type: string, options: Parameters<typeof Conversion.init>[0] extends infer O ? Omit<O & object, 'input' | 'output'> : never, onProgress?: (part: number) => void) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS }), target = new BufferTarget();
  // `tags: {}` leaves out everything a phone writes beside the picture and sound, where it was filmed included.
  const c = await Conversion.init({ ...options, input, output: new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }), tags: {}, showWarnings: false } as Parameters<typeof Conversion.init>[0]);
  if (!c.isValid) throw new Error('cannot convert');
  if (onProgress) c.onProgress = onProgress;
  await c.execute();
  return new Blob([target.buffer!], { type });
}

/** Many phones film in HEVC, which some browsers can't read. Without this check the video would come out with sound and no picture. */
export async function checkReadable(file: Blob) {
  const track = await new Input({ source: new BlobSource(file), formats: ALL_FORMATS }).getPrimaryVideoTrack();
  if (track && !(await track.canDecode())) throw new KalaError('invalid', 'This browser can’t read the way this video was filmed. Share it from the KALA app on your phone, or try another browser.');
}

/** Makes a video small enough to play on a phone connection, in this browser, so the original never leaves the device. */
export async function shrink(file: Blob, seconds: number, onProgress?: (part: number) => void): Promise<Blob> {
  const track = await new Input({ source: new BlobSource(file), formats: ALL_FORMATS }).getPrimaryVideoTrack();
  if (!track) throw new KalaError('invalid', 'That file has no picture in it. Share it as a sound instead.');
  const w = await track.getDisplayWidth(), h = await track.getDisplayHeight(), k = Math.min(1, LONGEST / Math.max(w, h));
  const room = (VIDEO_TARGET_BYTES * 8 * 0.9) / Math.max(1, seconds) - SOUND, bitrate = Math.round(Math.min(2_500_000, room));
  const plays = (await track.getCodec()) === 'avc';
  // Small already and in the format every phone plays: only the hidden notes go.
  if (plays && k === 1 && file.size <= VIDEO_TARGET_BYTES * 0.9) { try { return await convert(file, 'video/mp4', { copy: { mode: 'preferred' } }, onProgress); } catch { /* made again below */ } }
  const size = { width: even(w * k), height: even(h * k) };
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1', 'vp8'], { ...size, bitrate }), audio = await getFirstEncodableAudioCodec(['aac', 'opus'], { bitrate: SOUND });
  if (!codec) throw new KalaError('invalid', 'This browser can’t make a video small enough to share. Update it, or try Chrome, Edge or Safari.');
  const small = await convert(file, 'video/mp4', { video: { ...size, fit: 'contain', codec, bitrate, forceTranscode: true }, audio: audio ? { codec: audio, bitrate: SOUND, forceTranscode: true } : undefined }, onProgress);
  if (small.size > VIDEO_TARGET_BYTES) throw new KalaError('invalid', 'That video is still too large after making it smaller. Try a shorter one.');
  return small;
}

/** A phone's voice recording can carry where it was made. This keeps the sound and nothing else. */
export const cleanSound = (file: Blob) => convert(file, 'audio/mp4', { video: { discard: true }, copy: { mode: 'preferred' } });
