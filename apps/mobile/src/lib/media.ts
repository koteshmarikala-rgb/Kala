import * as DocumentPicker from 'expo-document-picker';
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { createVideoPlayer } from 'expo-video';
import { KalaError, type FileKind } from '@kala/types';
import { checkFile, LIMITS } from '@kala/business-logic';
import { fileAt } from './files';

export interface Prepared { file: Blob; kind: FileKind; thumb: Blob | null; width: number; height: number; seconds?: number; uri: string; name?: string }
export type Source = 'library' | 'camera' | 'audio';

const unreadable = () => new KalaError('invalid', 'That file couldn’t be opened. It may be damaged.');
/** Saving a picture again also turns it the right way up and leaves out where it was taken. */
async function save(from: string | ImageRef, w: number, h: number, max: number, keepClear = false) {
  const k = max / Math.max(w, h), job = ImageManipulator.manipulate(from as string);
  const r = await (await (k < 1 ? job.resize({ width: Math.round(w * k), height: Math.round(h * k) }) : job).renderAsync()).saveAsync({ format: keepClear ? SaveFormat.WEBP : SaveFormat.JPEG, compress: 0.84 });
  return { ...r, blob: await fileAt(r.uri, keepClear ? 'image/webp' : 'image/jpeg') };
}

async function image(a: ImagePicker.ImagePickerAsset): Promise<Prepared> {
  const clear = a.mimeType === 'image/png' || a.mimeType === 'image/webp' || a.mimeType === 'image/gif'; // These can have see-through parts, which JPEG would fill in.
  try {
    const thumb = await save(a.uri, a.width, a.height, 900, clear);
    // An animated GIF would stop moving if it were saved again.
    if (a.mimeType === 'image/gif') { const file = await fileAt(a.uri, 'image/gif'); checkFile(file); return { file, kind: 'image', thumb: thumb.blob, width: a.width, height: a.height, uri: a.uri }; }
    const full = await save(a.uri, a.width, a.height, 2400, clear);
    checkFile(full.blob);
    return { file: full.blob, kind: 'image', thumb: thumb.blob, width: full.width, height: full.height, uri: full.uri };
  } catch (e) { throw e instanceof KalaError ? e : unreadable(); }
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

async function video(a: ImagePicker.ImagePickerAsset): Promise<Prepared> {
  const type = a.mimeType ?? (/\.mov$/i.test(a.fileName ?? a.uri) ? 'video/quicktime' : 'video/mp4');
  const file = await fileAt(a.uri, type), seconds = (a.duration ?? 0) / 1000;
  checkFile(file, seconds);
  const poster = await still(a.uri, seconds);
  // The still knows which way up the video is.
  return { file, kind: 'video', thumb: poster?.blob ?? null, width: poster?.width || a.width || 1280, height: poster?.height || a.height || 720, seconds, uri: a.uri };
}

/** Lets someone choose a file, checks it against KALA's limits and makes its preview. Null when they change their mind. */
export async function choose(from: Source): Promise<Prepared | null> {
  if (from === 'audio') {
    const r = await DocumentPicker.getDocumentAsync({ type: 'audio/*' }), a = r.assets?.[0];
    if (!a) return null;
    const file = await fileAt(a.uri, a.mimeType ?? 'audio/mpeg');
    if (checkFile(file) !== 'audio') throw new KalaError('invalid', 'Choose an MP3, WAV or M4A file.');
    return { file, kind: 'audio', thumb: null, width: 800, height: 800, uri: a.uri, name: a.name };
  }
  if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new KalaError('not_allowed', 'KALA can’t use the camera. You can allow it in your phone’s settings.');
  const r = from === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], videoMaxDuration: LIMITS.videoSeconds });
  const a = r.assets?.[0];
  return a ? a.type === 'video' ? video(a) : image(a) : null;
}

export async function chooseAvatar(): Promise<Blob | null> {
  const a = (await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] })).assets?.[0];
  if (!a) return null;
  const side = Math.min(a.width, a.height);
  try {
    const square = await ImageManipulator.manipulate(a.uri).crop({ originX: (a.width - side) / 2, originY: (a.height - side) / 2, width: side, height: side }).renderAsync();
    return (await save(square, side, side, 400)).blob;
  } catch { throw unreadable(); }
}
