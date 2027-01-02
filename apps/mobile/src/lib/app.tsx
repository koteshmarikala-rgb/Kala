import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform, Share, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { focusManager, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { type HomeSections, type WorkCard, KalaError, type ChallengeCard, type SharedKind } from '@kala/types';
import { indiaDay } from '@kala/business-logic';
import { track } from '@kala/analytics';
import { api, demo, SITE } from './backend';
import { useNav } from './nav';
import { reportError } from './usage';
import { T } from '../components/text';
import { C } from '../theme';

export { api, demo, SITE };
export const messageOf = (e: unknown) => (e instanceof KalaError ? e.message : 'Something went wrong. Check your connection and try again.');

// Checking for new messages pauses while the app is in the background.
if (Platform.OS !== 'web') AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));

type Act = <R>(work: () => Promise<R>, done?: string) => Promise<R | undefined>;
const ActContext = createContext<{ act: Act; say: (m: string) => void; toast: string | null }>(null!);

export function ActProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [toast, setToast] = useState<{ text: string } | null>(null);
  useEffect(() => api.onSessionChange(() => { client.invalidateQueries(); }), [client]);
  const say = useCallback((text: string) => {
    const t = { text };
    setToast(t);
    setTimeout(() => setToast((now) => (now === t ? null : now)), text.length > 60 ? 4500 : 3000);
  }, []);
  const act = useCallback<Act>(async (work, done) => {
    try {
      const r = await work();
      await client.invalidateQueries();
      if (done) say(done);
      return r;
    } catch (e) {
      if (!(e instanceof KalaError)) { console.warn(e); reportError(e); }
      say(messageOf(e));
      return undefined;
    }
  }, [client, say]);
  const value = useMemo(() => ({ act, say, toast: toast?.text ?? null }), [act, say, toast]);
  return <ActContext value={value}>{children}<Toast /></ActContext>;
}
/** Runs a change, refreshes what's on screen, and shows the outcome. Resolves to undefined on failure. */
export const useAct = () => use(ActContext);

/** Also placed inside every sheet, because a sheet covers the rest of the app. */
export function Toast() {
  const { toast } = useAct();
  if (!toast) return null;
  return <View pointerEvents="none" style={s.toastArea}><View accessibilityLiveRegion="polite" style={s.toast}><T color={C.night}>{toast}</T></View></View>;
}
const s = StyleSheet.create({
  toastArea: { position: 'absolute', left: 16, right: 16, bottom: 104, alignItems: 'center', zIndex: 50 },
  toast: { backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12 },
});

export const useSession = () => useQuery({ queryKey: ['session'], queryFn: () => api.session() });
/** Screens further back stay in memory. They only refresh once they're in view again. */
export const useScreenQuery = <R,>(o: UseQueryOptions<R>) => useQuery({ ...o, subscribed: useIsFocused() });

/** Wraps an action so that signed-out visitors go to sign-in first. */
export function useGate() {
  const { data: me } = useSession(), nav = useNav();
  return (action: () => void) => {
    if (me?.onboarded) action();
    else if (me) nav.popTo('Start');
    else nav.navigate('SignIn');
  };
}

/** Links go to the website, so they work for people without the app. */
export function useShare() {
  const { say } = useAct();
  return async (what: SharedKind, path: string, title: string) => {
    if (demo) return say('Links can be shared in the live app, not in this preview.');
    const url = `${SITE}${path}?from=${what}`;
    try {
      const r = await Share.share(Platform.OS === 'ios' ? { url } : { title: `${title} on KALA`, message: url });
      if (r.action === Share.sharedAction) track('share_link', { what, method: 'share' });
    } catch { say(`Share this link: ${url}`); }
  };
}

/** Counts a member's visit once a day, also when the app was left open overnight. */
export function useVisits(member?: string) {
  useEffect(() => {
    if (!member) return;
    let last = '';
    const look = () => {
      const today = indiaDay(Date.now());
      if (AppState.currentState !== 'active' || last === today) return;
      last = today;
      api.recordVisit().catch(() => { last = ''; });
    };
    look();
    const sub = AppState.addEventListener('change', look);
    return () => sub.remove();
  }, [member]);
}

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
/** "today", "tomorrow" or "on 27 Dec". */
export function closes(c: Pick<ChallengeCard, 'votingEndsAt'>) {
  const days = Math.round((new Date(c.votingEndsAt).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `on ${date(c.votingEndsAt)}`;
}
/** What's on the Stage: new work from the member's own theatres and people first, then what suits their taste. */
export const onStage = (h: HomeSections): WorkCard[] => {
  const near = [...h.fromTheatres, ...h.following].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return [...new Map([...near, ...h.forYou, ...h.newArtists, ...h.trending].map((w) => [w.id, w])).values()];
};
export function ago(at: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  const d = Math.round(m / 1440);
  return d < 30 ? `${d} ${d === 1 ? 'day' : 'days'} ago` : new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
export const flip = <X,>(xs: X[], x: X) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
