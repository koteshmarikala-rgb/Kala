import { KalaError, type ComplaintKind, type FileKind, type ReportReason, type Severity } from '@kala/types';

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
const MB = 1024 * 1024;

export const LIMITS = {
  imageBytes: 15 * MB,
  audioBytes: 20 * MB,
  videoBytes: 50 * MB,
  videoSeconds: 60,
  connectionRequestsPerDay: 20,
  uploadsPerDay: 30,
  commentsPerHour: 60,
  messagesPerHour: 120,
  reportsPerDay: 30,
  updatesPerDay: 20,
  requestExpiryDays: 30,
  retryAfterDeclineDays: 90,
  newArtistWorks: 3,
  newArtistDays: 7,
} as const;

export function mediaKindOf(mime: string): FileKind | null {
  if (/^image\/(jpeg|png|webp|gif)$/.test(mime)) return 'image';
  if (/^audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|x-m4a|aac)$/.test(mime)) return 'audio';
  if (/^video\/(mp4|webm|quicktime)$/.test(mime)) return 'video';
  return null;
}

const text = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
/** What a file really is, from its first bytes. A name or a declared type can say anything. */
export function kindOfBytes(b: Uint8Array): FileKind | null {
  if ((b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) || text(b, 0, 8) === '\x89PNG\r\n\x1a\n' || /^GIF8[79]a/.test(text(b, 0, 6)) || (text(b, 0, 4) === 'RIFF' && text(b, 8, 4) === 'WEBP')) return 'image';
  if (text(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0) || (text(b, 0, 4) === 'RIFF' && text(b, 8, 4) === 'WAVE') || text(b, 0, 4) === 'OggS') return 'audio';
  if (text(b, 4, 4) === 'ftyp') return text(b, 8, 3) === 'M4A' ? 'audio' : /^(avif|heic|heix|mif1)/.test(text(b, 8, 4)) ? null : 'video';
  if (['moov', 'mdat', 'wide', 'free'].includes(text(b, 4, 4)) || (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3)) return 'video';
  return null;
}
/** Throws when the contents don't match the declared type. Sound can sit in a video's kind of file. */
export function checkBytes(kind: FileKind, first: Uint8Array) {
  const real = kindOfBytes(first);
  if (real !== kind && !(kind === 'audio' && real === 'video')) throw new KalaError('invalid', 'That file isn’t what its name says. Choose a picture, a sound or a video.');
}

/** Takes the comments and hidden notes out of a GIF, where apps can leave a place or a name, and keeps every frame. */
export function cleanGif(b: Uint8Array): Uint8Array {
  const out: Uint8Array[] = [], colours = (flags: number) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  const blocks = (at: number) => { while (b[at]) at += b[at]! + 1; return at + 1; }; // Runs of up to 255 bytes, ended by a zero.
  let at = 13 + colours(b[10]!);
  out.push(b.subarray(0, at));
  while (at < b.length && b[at] !== 0x3b) {
    const from = at;
    if (b[at] === 0x21) {
      at = blocks(at + 2);
      const label = b[from + 1], app = text(b, from + 3, 11);
      if (label === 0xf9 || (label === 0xff && /^(NETSCAPE2\.0|ANIMEXTS1\.0)$/.test(app))) out.push(b.subarray(from, at));
    } else if (b[at] === 0x2c) { at = blocks(at + 10 + colours(b[at + 9]!) + 1); out.push(b.subarray(from, at)); }
    else break; // Damaged from here on, so the rest is left out.
  }
  out.push(Uint8Array.of(0x3b));
  const whole = new Uint8Array(out.reduce((n, x) => n + x.length, 0));
  let n = 0; for (const x of out) { whole.set(x, n); n += x.length; }
  return whole;
}

/** What a video is made small enough for: a minute at about 1.4 Mbps. */
export const VIDEO_TARGET_BYTES = 12 * MB;

/** Throws when a file can't be published. `seconds` is only needed for video. */
export function checkFile(file: { type: string; size: number }, seconds = 0): FileKind {
  const kind = mediaKindOf(file.type);
  if (!kind) throw new KalaError('invalid', 'KALA accepts JPG, PNG, WebP or GIF images, MP3, WAV or M4A audio, and MP4 or WebM video.');
  const max = { image: LIMITS.imageBytes, audio: LIMITS.audioBytes, video: LIMITS.videoBytes }[kind];
  if (file.size > max) throw new KalaError('invalid', `That ${kind} is ${(file.size / MB).toFixed(0)} MB. The limit is ${max / MB} MB.`);
  if (kind === 'video' && seconds > LIMITS.videoSeconds + 0.5)
    throw new KalaError('invalid', `That video is ${Math.round(seconds)} seconds long. The limit is ${LIMITS.videoSeconds} seconds.`);
  return kind;
}

/** Severity and target response time per report reason. Intimate images: 2 hours under the IT Rules as amended in February 2026. */
export const REPORT_RULES: Record<ReportReason, { severity: Severity; targetHours: number }> = {
  child_safety: { severity: 'critical', targetHours: 1 },
  sexual: { severity: 'critical', targetHours: 2 },
  harassment: { severity: 'high', targetHours: 24 },
  stolen: { severity: 'high', targetHours: 48 },
  ai_undisclosed: { severity: 'medium', targetHours: 72 },
  spam: { severity: 'medium', targetHours: 72 },
  other: { severity: 'low', targetHours: 168 },
};
/** The same rules give court and government orders 3 hours, and other complaints 7 days. */
export const COMPLAINT_HOURS: Record<ComplaintKind, number> = { intimate: 2, order: 3, copyright: 168, privacy: 168, other: 168 };
export const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
