import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { DISCIPLINES, type Discipline, type Profile, type StageRole } from '@kala/types';
import { USAGE_WORDING, usernameFrom } from '@kala/business-logic';
import { username as usernameRule } from '@kala/schemas';
import { track } from '@kala/analytics';
import { api, joinedWith, recordArrival, useAct, useSession } from '../lib/api';
import { People } from '../components/cards';
import { Button, Check, Chip, Field, Load, Page, Title } from '../components/ui';

const WAYS: { roles: StageRole[]; title: string; text: string }[] = [
  { roles: ['audience'], title: 'To look and listen', text: 'I’m a viewer. I enjoy what other people make.' },
  { roles: ['performer'], title: 'To show what I make', text: 'I’m an artist, whether I’ve just begun or have done it for years.' },
  { roles: ['performer', 'audience'], title: 'Both', text: 'I make things, and I love what others make.' },
];
const same = (a: StageRole[] | null, b: StageRole[]) => a?.join() === b.join();
const EMPTY = { roles: null as StageRole[] | null, disciplines: [] as Discipline[], interests: [] as string[], displayName: '', username: '' };
const DRAFT = 'kala-joining';
type Draft = typeof EMPTY & { step: number; who?: string };
const loadDraft = (who: string, name: string): Draft => {
  try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? '') as Draft; if (d.who === who) return d; } catch { /* no draft saved */ }
  return { ...EMPTY, displayName: name, username: usernameFrom(name), step: 0 };
};
const flip = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

export function Onboarding() {
  const { data: me, isPending } = useSession();
  const [done, setDone] = useState(false), from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  if (isPending) return null;
  if (!me) return <Navigate to="/signin" replace />;
  if (me.onboarded) return done && from === '/' ? <MeetPeople /> : <Navigate to={from} replace />; // Whoever came for a work goes back to it.
  return <Steps key={me.id} me={me} onDone={() => setDone(true)} />;
}

function Steps({ me, onDone }: { me: Profile; onDone: () => void }) {
  const who = me.id, [f, setF] = useState<Draft>(() => loadDraft(who, me.displayName)), [own, setOwn] = useState(false), [count, setCount] = useState(false);
  const [adult, setAdult] = useState(false), [terms, setTerms] = useState(false);
  const { act } = useAct();
  const set = (p: Partial<Draft>) => setF((x) => ({ ...x, ...p }));
  // Lets someone close the app halfway and pick up where they stopped.
  useEffect(() => { try { localStorage.setItem(DRAFT, JSON.stringify({ ...f, who })); } catch { /* storage refused */ } }, [f, who]);
  useEffect(() => { scrollTo(0, 0); }, [f.step]);

  const wellFormed = usernameRule.safeParse(f.username).success;
  const { data: free } = useQuery({ queryKey: ['username', f.username], queryFn: () => api.usernameAvailable(f.username), enabled: wellFormed });
  const ready = [!!f.roles, f.disciplines.length > 0, !!f.displayName.trim() && wellFormed && free === true && adult && terms][f.step];
  const finish = async () => {
    const { step: _s, who: _w, roles, ...rest } = f;
    const p = await act(async () => {
      const joined = await api.completeOnboarding({ ...rest, stageRoles: roles!, bio: '', city: '', showCity: true, adult: true, terms: true });
      onDone(); // Before the session refreshes, or the page would leave for Home without the last step.
      return joined;
    });
    if (!p) return;
    if (count) await api.setChoice('usage', true, USAGE_WORDING).catch(() => {}); // They can say yes again in Settings.
    recordArrival();
    track('sign_up', { method: joinedWith() });
    track('onboarding_complete', { role: p.role, disciplines: p.disciplines.join(','), interests_count: p.interests.length });
    try { localStorage.removeItem(DRAFT); } catch { /* storage refused */ }
  };
  const nameHint = !f.username ? 'Lowercase letters, numbers and underscores.' : !wellFormed ? 'Use 3 to 20 lowercase letters, numbers or underscores.' : free === undefined ? 'Checking…' : free ? `${f.username} is available.` : `${f.username} is taken.`;

  return (
    <Page narrow>
      <div role="progressbar" aria-label="Joining KALA" aria-valuemin={1} aria-valuemax={3} aria-valuenow={f.step + 1} className="mb-8 flex gap-1.5">{[0, 1, 2].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= f.step ? 'bg-green' : 'bg-line'}`} />)}</div>
      {f.step === 0 && <>
        <Title sub="You can change this whenever you like.">What brings you to KALA?</Title>
        <div className="grid gap-3" role="radiogroup" aria-label="What brings you to KALA?">{WAYS.map((w) => { const on = same(f.roles, w.roles); return <button key={w.title} type="button" role="radio" aria-checked={on} onClick={() => set({ roles: w.roles })} className={`rounded-2xl border p-5 text-left ${on ? 'border-green bg-green text-white' : 'border-[#cfc9bd] bg-surface hover:border-ink'}`}><span className="block text-xl font-semibold">{w.title}</span><span className={on ? 'text-green-soft' : 'text-muted'}>{w.text}</span></button>; })}</div>
      </>}
      {f.step === 1 && <><Title sub="One is enough. It decides what you see first.">{same(f.roles, ['audience']) ? 'What do you like to look at or hear?' : 'Which art forms are yours?'}</Title><div className="flex flex-wrap gap-2.5">{DISCIPLINES.map((d) => <Chip key={d} on={f.disciplines.includes(d)} onClick={() => set({ disciplines: flip(f.disciplines, d) })}>{d}</Chip>)}</div></>}
      {f.step === 2 && <><Title>How should people know you?</Title><div className="space-y-5">
        <Field label="Name">{(id) => <input id={id} className="field" autoComplete="name" maxLength={60} value={f.displayName} onChange={(e) => set({ displayName: e.target.value, ...(own ? {} : { username: usernameFrom(e.target.value) }) })} />}</Field>
        <Field label="Username" hint={<span aria-live="polite" className={wellFormed && free === false ? 'text-danger' : free && wellFormed ? 'text-green' : ''}>{nameHint}</span>}>{(id) => <input id={id} className="field" autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={20} value={f.username} onChange={(e) => { setOwn(true); set({ username: e.target.value.toLowerCase().trim() }); }} />}</Field>
        <div className="space-y-2">
          <Check checked={adult} onChange={setAdult}>I’m 18 or older.</Check>
          <Check checked={terms} onChange={setTerms}>I accept the <Link to="/legal/terms" className="text-green underline">Terms</Link>, the <Link to="/legal/privacy" className="text-green underline">Privacy notice</Link> and the <Link to="/legal/guidelines" className="text-green underline">Community Guidelines</Link>.</Check>
          <Check checked={count} onChange={setCount}>Optional: {USAGE_WORDING}</Check>
        </div>
      </div></>}
      <div className="mt-10 flex justify-between">
        {f.step ? <Button look="bare" onClick={() => set({ step: f.step - 1 })}>Back</Button> : <span />}
        <Button disabled={!ready} onClick={() => (f.step === 2 ? finish() : set({ step: f.step + 1 }))}>{f.step === 2 ? 'Enter KALA' : 'Continue'}</Button>
      </div>
    </Page>
  );
}

function MeetPeople() {
  const navigate = useNavigate(), from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  // Keep the same people on screen while some are being followed.
  const first = useQuery({ queryKey: ['first-people'], queryFn: async () => (await api.discoverArtists({})).slice(0, 6).map((a) => a.username), staleTime: Infinity, gcTime: 0, refetchOnMount: false });
  const names = useRef<string[]>(undefined);
  names.current ??= first.data;
  const all = useQuery({ queryKey: ['meet'], enabled: !!first.data, gcTime: 0, queryFn: () => Promise.all(names.current!.map((u) => api.profile(u))) });
  return (
    <Page>
      <Title sub="Follow anyone who interests you, or skip this and look around first.">A few people you might get along with</Title>
      <Load q={all}>{(people) => <People people={people} />}</Load>
      <div className="mt-8 flex justify-end"><Button onClick={() => navigate(from)}>Continue to KALA</Button></div>
    </Page>
  );
}
