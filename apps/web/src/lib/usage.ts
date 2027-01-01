import { KalaError } from '@kala/types';
import { onTrack } from '@kala/analytics';
import { api } from './api';

// Adds up what happens in this tab and sends only the totals, so KALA never learns who did what.
let allowed = false;
/** Nothing is counted until the person has said yes. */
export const allowCounting = (yes: boolean) => { allowed = yes; if (!yes) waiting = {}; };
let waiting: Record<string, number> = {};
const send = () => {
  const events = waiting;
  if (!Object.keys(events).length) return;
  waiting = {};
  api.recordUse(events).catch(() => {});
};
let told = 0;
/** Tells KALA that something broke: the message, the kind of page, and nothing the person typed. */
export function reportError(e: unknown) {
  if (e instanceof KalaError || told >= 5) return; // A rule being explained isn't a fault, and one broken page shouldn't send hundreds.
  const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  if (/Failed to fetch|NetworkError|Load failed|ResizeObserver/.test(message)) return; // The connection, not KALA.
  told++;
  const place = window.location.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id').replace(/^\/(u|messages)\/.+/, '/$1/:name').replace(/\/join\/.+/, '/join/:code');
  // Quoted words in a message can be something a person wrote.
  api.recordError(message.replace(/(["'“`]).*?["'”`]/g, '…'), place, import.meta.env.VITE_VERSION ?? 'web').catch(() => {});
}
export function startCounting() {
  onTrack((name) => { if (allowed) waiting[name] = (waiting[name] ?? 0) + 1; });
  setInterval(send, 30_000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send(); });
  window.addEventListener('error', (e) => reportError(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
}
