import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { browserStore, createDemoApi, createSupabaseApi, type DemoApi, type KalaApi } from '@kala/api-client';
import { KalaError } from '@kala/types';

export const isSingleFile = import.meta.env.MODE === 'singlefile';

// An emailed link that no longer works comes back with the reason in the address. Read it before Supabase clears it.
const problem = new URLSearchParams(isSingleFile ? '' : window.location.hash.slice(1)).get('error_code');
export const signInProblem = !problem ? null : problem === 'otp_expired' ? 'That link has expired or was already used. Send yourself a new one.' : 'That sign-in link didn’t work. Send yourself a new one.';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env;
/** Demo tools (switching person, reset). Null when the app is connected to Supabase. */
export const demo: DemoApi | null = url && key && !isSingleFile ? null : createDemoApi(browserStore());
export const api: KalaApi = demo ?? createSupabaseApi(url!, key!, { siteUrl: window.location.origin });

export const messageOf = (e: unknown) => (e instanceof KalaError ? e.message : 'Something went wrong. Please try again.');

type Act = <T>(work: () => Promise<T>, done?: string) => Promise<T | undefined>;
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
  const act = useCallback<Act>(async (work, done) => {
    try {
      const r = await work();
      await client.invalidateQueries();
      if (done) say(done);
      return r;
    } catch (e) {
      if (!(e instanceof KalaError)) console.error(e);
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
/** Runs a change, refreshes what's on screen, and shows the outcome. Resolves to undefined on failure. */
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

export function ago(at: string) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  const d = Math.round(m / 1440);
  return d < 30 ? `${d} ${d === 1 ? 'day' : 'days'} ago` : new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
