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
