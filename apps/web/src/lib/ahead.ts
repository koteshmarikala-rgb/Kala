import { useEffect, useRef } from 'react';
import type { SentFile } from '@kala/api-client';
import { api } from './api';
import type { Prepared } from './media';

// Files that were sent ahead and never shared, because the page was closed. They are deleted on a later visit.
const KEY = 'kala-sent-ahead', DAY = 86_400_000;
const left = (): (SentFile & { at: number })[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
const keep = (list: unknown[]) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private window */ } };
const forget = (id: string) => keep(left().filter((s) => s.id !== id));
const drop = (s: SentFile) => api.dropFile(s).then(() => forget(s.id)).catch(() => {});

/** Sends the chosen file while its words are being written, so that Publish has little left to do. */
export function useAhead() {
  const now = useRef<{ media: Prepared; going: Promise<SentFile> } | null>(null);
  const start = (media: Prepared) => {
    const going = api.sendFile(media).then((s) => { keep([...left(), { ...s, at: Date.now() }]); return s; });
    going.catch(() => {}); // Publish tries again, and says so if that fails too.
    now.current = { media, going };
    return going;
  };
  const clear = () => { now.current?.going.then(drop, () => {}); now.current = null; };
  useEffect(() => {
    left().filter((s) => Date.now() - s.at > DAY).forEach(drop);
    return clear;
  }, []);
  return {
    choose: (media: Prepared) => { clear(); start(media); },
    /** The sent file, waiting for it or sending it again if needed. */
    async file(media: Prepared) {
      if (now.current?.media !== media) return start(media);
      return now.current.going.catch(() => start(media));
    },
    clear,
    /** The work is shared, so its files stay. */
    used: () => { now.current?.going.then((s) => forget(s.id), () => {}); now.current = null; },
  };
}
