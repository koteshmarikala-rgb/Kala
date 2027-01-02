import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { browserStore, createDemoApi, createSupabaseApi, type DemoApi, type KalaApi } from '@kala/api-client';
import { reportError } from './usage';
import { KalaError, type ChallengeCard, type SharedKind } from '@kala/types';
import { indiaDay } from '@kala/business-logic';
import { track } from '@kala/analytics';

export const isSingleFile = import.meta.env.MODE === 'singlefile';

// An emailed link that no longer works comes back with the reason in the address. Read it before Supabase clears it.
const problem = new URLSearchParams(isSingleFile ? '' : window.location.hash.slice(1)).get('error_code');
export const signInProblem = !problem ? null : problem === 'otp_expired' ? 'That link has expired or was already used. Send yourself a new one.' : 'That sign-in link didn’t work. Send yourself a new one.';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env;
/** Demo tools (switching person, reset). Null when the app is connected to Supabase. */
export const demo: DemoApi | null = url && key && !isSingleFile ? null : createDemoApi(browserStore());
export const api: KalaApi = demo ?? createSupabaseApi(url!, key!, { siteUrl: window.location.origin });

// Links shared from KALA end in ?from=<what was shared>. Remember it until the visitor joins, and tidy the address.
const ARRIVAL = 'kala-arrival';
const readArrival = () => { try { const [kind, at] = (localStorage.getItem(ARRIVAL) ?? '').split(' '); return kind && Date.now() - Number(at) < 30 * 86_400_000 ? (kind as SharedKind) : null; } catch { return null; } };
let arrival = readArrival();
if (!isSingleFile) {
  const here = new URL(window.location.href), from = here.searchParams.get('from');
  if (from && ['work', 'collection', 'challenge', 'theatre'].includes(from)) {
    arrival = from as SharedKind;
    try { localStorage.setItem(ARRIVAL, `${from} ${Date.now()}`); } catch { /* storage refused */ }
    here.searchParams.delete('from');
    window.history.replaceState(window.history.state, '', here);
  }
}
/** The emailed sign-in link may open in another browser, so it carries how the visitor arrived. */
export const keepArrival = (path: string) => (arrival && !isSingleFile ? `${path}?from=${arrival}` : path);
/** How they joined, remembered while they're away at Google or in their inbox. */
export const joiningWith = (method: 'email' | 'google') => { try { localStorage.setItem('kala-method', method); } catch { /* storage refused */ } };
export const joinedWith = () => { try { return localStorage.getItem('kala-method') === 'google' ? 'google' : 'email'; } catch { return 'email'; } };
/** Counting never gets in anyone's way: if it fails, the person carries on. */
export const recordArrival = () => {
  api.recordArrival(arrival ?? 'direct').catch(() => {});
  arrival = null;
  try { localStorage.removeItem(ARRIVAL); } catch { /* storage refused */ }
};
/** Counts a member's visit once a day, also when a tab left open is looked at again the next day. */
export function useVisits(member?: string) {
  useEffect(() => {
    if (!member) return;
    let last = '';
    const look = () => {
      const today = indiaDay(Date.now());
      if (document.visibilityState !== 'visible' || last === today) return;
      last = today;
      api.recordVisit().catch(() => { last = ''; });
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [member]);
}

export const messageOf = (e: unknown) => (e instanceof KalaError ? e.message : 'Something went wrong. Please try again.');

type Act = <T>(work: () => Promise<T>, done?: string, leaving?: boolean) => Promise<T | undefined>;
const ActContext = createContext<{ act: Act; say: (m: string) => void }>(null!);

export function ActProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  useEffect(() => api.onSessionChange(() => { client.invalidateQueries(); }), [client]);
  const say = useCallback((text: string) => {
    const key = Date.now();
    setToast({ text, key });
    setTimeout(() => setToast((t) => (t?.key === key ? null : t)), 4500);
  }, []);
  const act = useCallback<Act>(async (work, done, leaving) => {
    try {
      const r = await work();
      const fresh = client.invalidateQueries();
      if (!leaving) await fresh;
      if (done) say(done);
      return r;
    } catch (e) {
      if (!(e instanceof KalaError)) { console.error(e); reportError(e); }
      say(messageOf(e));
      return undefined;
    }
  }, [client, say]);
  const value = useMemo(() => ({ act, say }), [act, say]);
  return (
    <ActContext value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center md:bottom-8">
        {toast && <p key={toast.key} className="max-w-md rounded-xl bg-ink px-5 py-3 text-canvas shadow-xl">{toast.text}</p>}
      </div>
    </ActContext>
  );
}
/** Runs a change, refreshes what's on screen, and shows the outcome. Resolves to undefined on failure. Say `leaving` when another page opens next, so that nobody waits for this one to refresh. */
export const useAct = () => use(ActContext);

export const useSession = () => useQuery({ queryKey: ['session'], queryFn: () => api.session() });

/** Wraps an action so that signed-out visitors go to sign-in, then come back here. */
export function useGate() {
  const { data: me } = useSession();
  const navigate = useNavigate(), location = useLocation();
  return (action: () => void) => {
    if (me?.onboarded) action();
    else navigate(me ? '/welcome' : '/signin', { state: { from: location.pathname } });
  };
}

/** The demo has no pages of its own to link to, so its links open the live site. */
export const sharedLink = (what: SharedKind, path: string) => (isSingleFile ? 'https://kala-dusky.vercel.app/' : `${window.location.origin}${path}?from=${what}`);

/** Sends a link through the phone's share sheet, or copies it on a computer. */
export function useShare() {
  const { say } = useAct();
  return async (what: SharedKind, path: string, title: string) => {
    if (isSingleFile) return say('Links can be shared in the live app, not in this demo.');
    const url = sharedLink(what, path);
    if (typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: `${title} on KALA`, url }); track('share_link', { what, method: 'share' }); } catch { /* closed without sharing */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); track('share_link', { what, method: 'copy' }); say('Link copied.'); } catch { say(`Copy this link: ${url}`); }
  };
}

/** A date input's value, in the viewer's own time zone, and back again. */
export const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const at = (date: string, time: string) => (date ? new Date(`${date}T${time}`).toISOString() : '');

const date = (at: string) => new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
/** When a challenge opens or closes, counted in the viewer's own days. */
export function timing(c: Pick<ChallengeCard, 'state' | 'startsAt' | 'endsAt'>) {
  if (c.state === 'planned') return `opens ${date(c.startsAt)}, ends ${date(c.endsAt)}`;
  if (c.state === 'ended') return `ended ${date(c.endsAt)}`;
  const days = Math.round((new Date(c.endsAt).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? 'last day today' : days === 1 ? 'ends tomorrow' : `${days} days left`;
}

/** "10 minutes" or "a day", for how long an answer takes. */
export const TIMES: [minutes: number, label: string][] = [[10, '10 minutes'], [30, 'Half an hour'], [60, 'An hour'], [180, 'An afternoon'], [1440, 'A day or more']];
export const takes = (minutes: number) => TIMES.find(([m]) => minutes <= m)?.[1] ?? 'A day or more';

export function ago(at: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  const d = Math.round(m / 1440);
  return d < 30 ? `${d} ${d === 1 ? 'day' : 'days'} ago` : new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
