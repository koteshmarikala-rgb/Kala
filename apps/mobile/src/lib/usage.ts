import { AppState } from 'react-native';
import { KalaError } from '@kala/types';
import { onTrack } from '@kala/analytics';
import { api, BUILD } from './backend';
import { navigator } from './nav';

// Adds up what happens in this app and sends only the totals, so KALA never learns who did what.
let allowed = false, waiting: Record<string, number> = {}, told = 0;
/** Nothing is counted until the person has said yes. */
export const allowCounting = (yes: boolean) => { allowed = yes; if (!yes) waiting = {}; };
const send = () => {
  const events = waiting;
  if (!Object.keys(events).length) return;
  waiting = {};
  api.recordUse(events).catch(() => {});
};
/** Tells KALA that something broke: the message, the kind of screen, and nothing the person typed. */
export function reportError(e: unknown) {
  if (e instanceof KalaError || told >= 5) return; // A rule being explained isn't a fault, and one broken screen shouldn't send hundreds.
  const message = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  if (/Network request failed|Failed to fetch|NetworkError|Load failed|timed out|Aborted/i.test(message)) return; // The connection, not KALA.
  told++;
  const place = navigator.isReady() ? navigator.getCurrentRoute()?.name ?? 'start' : 'start';
  // Quoted words in a message can be something a person wrote.
  api.recordError(message.replace(/(["'“`]).*?["'”`]/g, '…'), place, String(BUILD || 'preview')).catch(() => {});
}
export function startCounting() {
  onTrack((name) => { if (allowed) waiting[name] = (waiting[name] ?? 0) + 1; });
  setInterval(send, 30_000);
  AppState.addEventListener('change', (s) => { if (s !== 'active') send(); });
  // Android and iOS keep one place for errors nobody caught. What it did before still happens.
  const all = (globalThis as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(f: (e: unknown, fatal?: boolean) => void): void } }).ErrorUtils;
  if (all) { const before = all.getGlobalHandler(); all.setGlobalHandler((e, fatal) => { reportError(e); before(e, fatal); }); }
}
