import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { createVideoPlayer } from 'expo-video';
import { KalaError, type FileKind } from '@kala/types';
import { checkBytes, checkFile, cleanGif, cleanMp4, LIMITS, VIDEO_TARGET_BYTES } from '@kala/business-logic';
import { BUILD } from './backend';
import { blobOf, fileAt } from './files';
import { shrink } from './shrink';

export interface Prepared { file: Blob; kind: FileKind; thumb: Blob | null; width: number; height: number; seconds?: number; uri: string; name?: string }
export type Source = 'library' | 'camera' | 'audio';

/** The file's own bytes, once they are what its name says. */
async function bytesOf(file: Blob, kind: FileKind) { const b = new Uint8Array(await file.arrayBuffer()); checkBytes(kind, b.subarray(0, 16)); return b; }
/** A version from GitHub says what really went wrong, so that whoever is trying it can pass it on. */
const forTeam = (why: unknown) => (BUILD ? ` (For KALA’s team: ${String(why).slice(0, 200)})` : '');
const unreadable = (why: unknown) => { console.warn('KALA media:', String(why)); return new KalaError('invalid', `That file couldn’t be opened. It may be damaged.${forTeam(why)}`); };
/** The parts an MP4 begins with, for that message. */
const boxes = (b: Uint8Array) => { const v = new DataView(b.buffer, b.byteOffset, b.byteLength), all: string[] = []; for (let at = 0; at + 16 <= b.length && all.length < 8;) { const n = v.getUint32(at), size = n === 1 ? Number(v.getBigUint64(at + 8)) : n; all.push(`${String.fromCharCode(...b.subarray(at + 4, at + 8))} ${size}`); if (size < 8) break; at += size; } return all.join(', '); };
/** Saving a picture again also turns it the right way up and leaves out where it was taken. */
async function save(from: string | ImageRef, w: number, h: number, max: number, keepClear = false) {
  const k = max / Math.max(w, h), job = ImageManipulator.manipulate(from as string);
  const r = await (await (k < 1 ? job.resize({ width: Math.round(w * k), height: Math.round(h * k) }) : job).renderAsync()).saveAsync({ format: keepClear ? SaveFormat.WEBP : SaveFormat.JPEG, compress: 0.84 });
  return { ...r, blob: await fileAt(r.uri, keepClear ? 'image/webp' : 'image/jpeg') };
}

async function image(a: ImagePicker.ImagePickerAsset): Promise<Prepared> {
  const clear = a.mimeType === 'image/png' || a.mimeType === 'image/webp' || a.mimeType === 'image/gif'; // These can have see-through parts, which JPEG would fill in.
  try {
    // An animated GIF would stop moving if it were saved again.
    if (a.mimeType === 'image/gif') { const thumb = await save(a.uri, a.width, a.height, 900, clear), gif = await fileAt(a.uri, 'image/gif'); checkFile(gif); const file = blobOf(cleanGif(await bytesOf(gif, 'image')), 'image/gif'); return { file, kind: 'image', thumb: thumb.blob, width: a.width, height: a.height, uri: a.uri }; }
    const full = await save(a.uri, a.width, a.height, 2400, clear);
    checkFile(full.blob);
    const thumb = await save(full.uri, full.width, full.height, 900, clear); // From the smaller copy, because opening a phone's own photo is the slow part.
    return { file: full.blob, kind: 'image', thumb: thumb.blob, width: full.width, height: full.height, uri: full.uri };
  } catch (e) { throw e instanceof KalaError ? e : unreadable(e); }
}

/** A still from early in the video. Without one, the video still uploads. */
async function still(uri: string, seconds: number) {
  const player = createVideoPlayer({ uri });
  try {
    if (player.status !== 'readyToPlay') await new Promise<void>((ok, no) => {
      const stop = setTimeout(() => { sub.remove(); no(new Error('slow')); }, 10_000);
      const sub = player.addListener('statusChange', ({ status }) => { if (status === 'readyToPlay' || status === 'error') { clearTimeout(stop); sub.remove(); if (status === 'error') no(new Error('video')); else ok(); } });
    });
    const [t] = await player.generateThumbnailsAsync([Math.min(1, seconds / 3)], { maxWidth: 900, maxHeight: 900 });
    return t ? await save(t as unknown as ImageRef, t.width, t.height, 900) : null;
  } catch { return null; } finally { player.release(); }
}

const LONGEST = 1280;
/** Small enough to play on a phone connection, and without where it was filmed. */
async function small(uri: string, file: Blob, longest: number, onProgress?: (part: number) => void): Promise<{ file: Blob; uri: string }> {
  // Small already, and in the format every phone plays: only the hidden notes go.
  if (file.type === 'video/mp4' && file.size <= VIDEO_TARGET_BYTES && longest <= LONGEST) try { const b = await bytesOf(file, 'video'); if (cleanMp4(b).h264) return { file: blobOf(b, file.type), uri }; } catch (e) { console.warn('KALA media, as it is:', String(e)); }
  try {
    const made = await shrink(uri, VIDEO_TARGET_BYTES, LONGEST, onProgress), less = await fileAt(made, 'video/mp4');
    if (less.size > VIDEO_TARGET_BYTES) throw new Error(`still ${less.size} bytes`);
    const b = await bytesOf(less, 'video'), was = boxes(b);
    try { cleanMp4(b); } catch { throw new Error(`made ${less.size} bytes, ${was}`); }
    return { file: blobOf(b, 'video/mp4'), uri: made };
  } catch (e) {
    // Not every phone can do this with every video. Then it goes as it is, when it's small enough to send, still without where it was filmed.
    console.warn('KALA media, making it smaller:', String(e));
    if (file.size > LIMITS.videoBytes) throw new KalaError('invalid', `This phone couldn’t make that video smaller, and it’s ${Math.round(file.size / 1048576)} MB. Videos up to ${LIMITS.videoBytes / 1048576} MB can go as they are, so try a shorter one.${forTeam(e)}`);
    const b = await bytesOf(file, 'video');
    if (file.type !== 'video/webm') cleanMp4(b);
    return { file: blobOf(b, file.type), uri };
  }
}

async function video(a: ImagePicker.ImagePickerAsset, onProgress?: (part: number) => void): Promise<Prepared> {
  const type = a.mimeType ?? (/\.mov$/i.test(a.fileName ?? a.uri) ? 'video/quicktime' : 'video/mp4');
  const original = await fileAt(a.uri, type), seconds = (a.duration ?? 0) / 1000;
  checkFile({ type, size: 0 }, seconds); // A minute from a new phone is often over 100 MB. What counts is the size once it's smaller.
  const less = await small(a.uri, original, Math.max(a.width, a.height), onProgress).catch((e) => { throw e instanceof KalaError ? e : unreadable(e); });
  const poster = await still(a.uri, seconds);
  // The still knows which way up the video is.
  return { file: less.file, kind: 'video', thumb: poster?.blob ?? null, width: poster?.width || a.width || 1280, height: poster?.height || a.height || 720, seconds, uri: less.uri };
}

/** Lets someone choose a file, checks it against KALA's limits and makes its preview. Null when they change their mind. */
export async function choose(from: Source, onProgress?: (part: number) => void): Promise<Prepared | null> {
  if (from === 'audio') {
    const r = await DocumentPicker.getDocumentAsync({ type: 'audio/*' }), a = r.assets?.[0];
    if (!a) return null;
    const original = await fileAt(a.uri, a.mimeType ?? 'audio/mpeg');
    if (checkFile(original) !== 'audio') throw new KalaError('invalid', 'Choose an MP3, WAV or M4A file.');
    const b = await bytesOf(original, 'audio');
    if (/mp4|m4a/.test(original.type)) cleanMp4(b); // A phone's voice recording can carry where it was made.
    const file = blobOf(b, original.type);
    return { file, kind: 'audio', thumb: null, width: 800, height: 800, uri: a.uri, name: a.name };
  }
  if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new KalaError('not_allowed', 'KALA can’t use the camera. You can allow it in your phone’s settings.');
  const r = from === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], videoMaxDuration: LIMITS.videoSeconds });
  const a = r.assets?.[0];
  return a ? a.type === 'video' ? video(a, onProgress) : image(a) : null;
}

export async function chooseAvatar(): Promise<Blob | null> {
  const a = (await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] })).assets?.[0];
  if (!a) return null;
  const side = Math.min(a.width, a.height);
  try {
    const square = await ImageManipulator.manipulate(a.uri).crop({ originX: (a.width - side) / 2, originY: (a.height - side) / 2, width: side, height: side }).renderAsync();
    return (await save(square, side, side, 400)).blob;
  } catch (e) { throw unreadable(e); }
}
