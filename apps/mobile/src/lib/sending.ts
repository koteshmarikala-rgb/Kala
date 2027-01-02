import { useSyncExternalStore } from 'react';
import type { SentFile } from '@kala/api-client/contract';
import { VIDEO_TARGET_BYTES } from '@kala/business-logic';
import { api } from './backend';
import { readKept, writeKept } from './kept';
import type { Prepared } from './media';

// A piece goes up while its maker is still writing about it, so that sharing it takes a moment.

/** Files that went up for a piece that isn't shared yet. Kept on the phone too, for when the app is closed halfway. */
const KEY = 'unshared';
const waiting = new Map<string, SentFile>();
const note = () => writeKept(KEY, JSON.stringify([...waiting.values()]));
/** Takes back what an earlier run of the app left behind. It never touches a shared work. */
export async function tidy() {
  let left: SentFile[] = [];
  try { left = JSON.parse((await readKept(KEY)) ?? '[]') as SentFile[]; } catch { /* cut off while it was written */ }
  for (const s of left) if (!waiting.has(s.id)) await api.dropFile(s).catch(() => {});
  note();
}

export class Upload {
  private going: Promise<SentFile> | null = null;
  private sent: SentFile | null = null;
  private over = false;
  constructor(private readonly p: Prepared) { if (p.file.size <= VIDEO_TARGET_BYTES) this.start().catch(() => {}); } // A large video waits for Share, because people pay for their data.
  /** The files, sent once. A try that failed is made again. */
  start(): Promise<SentFile> {
    if (this.going) return this.going;
    const now = api.sendFile({ file: this.p.file, thumb: this.p.thumb, seconds: this.p.seconds }).then((s) => {
      if (this.over) api.dropFile(s).catch(() => {});
      else { this.sent = s; waiting.set(s.id, s); note(); }
      return s;
    });
    now.catch(() => { if (this.going === now) this.going = null; });
    return (this.going = now);
  }
  /** What failed while they were writing gets one more try at once. */
  async ready() { const early = this.going; try { return await this.start(); } catch (e) { if (!early) throw e; return this.start(); } }
  /** It's part of a work now. */
  shared() { this.over = true; this.forget(); }
  /** They chose something else, or left. */
  drop() { if (this.over) return; this.over = true; const s = this.sent; if (s) { this.forget(); api.dropFile(s).catch(() => {}); } }
  private forget() { if (this.sent && waiting.delete(this.sent.id)) note(); }
}

/** A piece that is still on its way after its maker went on. */
export interface Job { title: string; uri?: string; /** Set once it has failed. */ problem?: string; again: () => void; drop: () => void }
let jobs: readonly Job[] = [];
const listeners = new Set<() => void>();
const show = (next: readonly Job[]) => { jobs = next; listeners.forEach((f) => f()); };
export const useJobs = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => jobs, () => jobs);
export const clearJobs = () => { jobs.forEach((j) => j.drop()); show([]); };

/** Watches a piece that takes longer, and lets its maker try again when it fails. */
export function follow(o: { title: string; uri?: string; going: Promise<string>; run: () => Promise<string>; done: (id: string) => void; drop: () => void; messageOf: (e: unknown) => string }) {
  let mine: Job;
  const put = (j: Job | null) => { const old = mine; if (j) mine = j; show(j ? (jobs.includes(old) ? jobs.map((x) => (x === old ? j : x)) : [...jobs, j]) : jobs.filter((x) => x !== old)); };
  const again = () => watch(o.run());
  const base = { title: o.title, uri: o.uri, again, drop: () => { put(null); o.drop(); } };
  const watch = (going: Promise<string>) => {
    put({ ...base });
    going.then((id) => { const here = jobs.includes(mine); put(null); if (here) o.done(id); }, (e) => { if (jobs.includes(mine)) put({ ...base, problem: o.messageOf(e) }); });
  };
  watch(o.going);
}
