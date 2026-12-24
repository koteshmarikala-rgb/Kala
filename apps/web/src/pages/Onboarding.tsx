import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { DISCIPLINES, INTERESTS, ROLES, type Discipline, type Role } from '@kala/types';
import { username as usernameRule } from '@kala/schemas';
import { track } from '@kala/analytics';
import { api, recordArrival, useAct, useSession } from '../lib/api';
import { People } from '../components/cards';
import { Button, Check, Chip, Field, Load, Page, Title } from '../components/ui';

const BLURB: Record<Role, string> = {
  enthusiast: 'I’m here to enjoy the show: to look, listen and collect.', artist: 'I make things and I’m ready for the stage.',
  learner: 'I’m finding my way into an art form.', organisation: 'We’re a school, company, gallery, studio or event.',
};
const EMPTY = { role: null as Role | null, disciplines: [] as Discipline[], interests: [] as string[], displayName: '', username: '', bio: '', city: '', showCity: true };
const DRAFT = 'kala-onboarding';
type Draft = typeof EMPTY & { step: number; who?: string };
const loadDraft = (who: string): Draft => {
  try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? '') as Draft; if (d.who === who) return d; } catch { /* no draft saved */ }
  return { ...EMPTY, step: 0 };
};
const flip = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

export function Onboarding() {
  const { data: me, isPending } = useSession();
  const [done, setDone] = useState(false);
  if (isPending) return null;
  if (!me) return <Navigate to="/signin" replace />;
  if (me.onboarded) return done ? <MeetPeople /> : <Navigate to="/" replace />;
  return <Steps key={me.id} who={me.id} onDone={() => setDone(true)} />;
}

function Steps({ who, onDone }: { who: string; onDone: () => void }) {
  const [f, setF] = useState<Draft>(() => loadDraft(who));
  const [adult, setAdult] = useState(false), [terms, setTerms] = useState(false);
  const { act } = useAct();
  const set = (p: Partial<Draft>) => setF((x) => ({ ...x, ...p }));
  // Lets someone close the app halfway and pick up where they stopped.
  useEffect(() => { try { localStorage.setItem(DRAFT, JSON.stringify({ ...f, who })); } catch { /* storage refused */ } }, [f, who]);
  useEffect(() => { scrollTo(0, 0); }, [f.step]);

  const wellFormed = usernameRule.safeParse(f.username).success;
  const { data: free } = useQuery({ queryKey: ['username', f.username], queryFn: () => api.usernameAvailable(f.username), enabled: wellFormed });
  const ready = [!!f.role, f.disciplines.length > 0, f.interests.length >= 5, !!f.displayName.trim() && wellFormed && free === true, adult && terms][f.step];
  const finish = async () => {
    const { step: _s, who: _w, role, ...rest } = f;
    const p = await act(async () => {
      const joined = await api.completeOnboarding({ ...rest, role: role!, adult: true, terms: true });
      onDone(); // Before the session refreshes, or the page would leave for Home without the last step.
      return joined;
    });
    if (!p) return set({ step: 3 });
    recordArrival();
    track('sign_up', { method: 'email' });
    track('onboarding_complete', { role: p.role, disciplines: p.disciplines.join(','), interests_count: p.interests.length });
    try { localStorage.removeItem(DRAFT); } catch { /* storage refused */ }
  };
  const nameHint = !f.username ? 'Lowercase letters, numbers and underscores.' : !wellFormed ? 'Use 3 to 20 lowercase letters, numbers or underscores.' : free === undefined ? 'Checking…' : free ? `${f.username} is available.` : `${f.username} is taken.`;

  return (
    <Page narrow>
      <div role="progressbar" aria-label="Joining KALA" aria-valuemin={1} aria-valuemax={5} aria-valuenow={f.step + 1} className="mb-8 flex gap-1.5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= f.step ? 'bg-green' : 'bg-line'}`} />)}</div>
      {f.step === 0 && <>
        <Title>What brings you to KALA?</Title>
        <div className="grid gap-3" role="radiogroup" aria-label="What brings you to KALA?">{(Object.keys(BLURB) as Role[]).map((r) => <button key={r} type="button" role="radio" aria-checked={f.role === r} onClick={() => set({ role: r })} className={`rounded-2xl border p-5 text-left ${f.role === r ? 'border-green bg-green text-white' : 'border-[#cfc9bd] bg-surface hover:border-ink'}`}><span className="block text-xl font-semibold">{ROLES[r]}</span><span className={f.role === r ? 'text-green-soft' : 'text-muted'}>{BLURB[r]}</span></button>)}</div>
      </>}
      {f.step === 1 && <><Title sub="Choose at least one. They can be things you make or things you love.">Which art forms are yours?</Title><div className="flex flex-wrap gap-2.5">{DISCIPLINES.map((d) => <Chip key={d} on={f.disciplines.includes(d)} onClick={() => set({ disciplines: flip(f.disciplines, d) })}>{d}</Chip>)}</div></>}
      {f.step === 2 && <><Title sub={`Choose at least 5. This is how KALA makes your first introductions. ${f.interests.length} chosen.`}>What do you keep coming back to?</Title><div className="flex flex-wrap gap-2.5">{INTERESTS.map((d) => <Chip key={d} on={f.interests.includes(d)} onClick={() => set({ interests: flip(f.interests, d) })}>{d}</Chip>)}</div></>}
      {f.step === 3 && <><Title>How should people know you?</Title><div className="space-y-5">
        <Field label="Name">{(id) => <input id={id} className="field" autoComplete="name" maxLength={60} value={f.displayName} onChange={(e) => set({ displayName: e.target.value })} />}</Field>
        <Field label="Username" hint={<span aria-live="polite" className={wellFormed && free === false ? 'text-danger' : free && wellFormed ? 'text-green' : ''}>{nameHint}</span>}>{(id) => <input id={id} className="field" autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={20} value={f.username} onChange={(e) => set({ username: e.target.value.toLowerCase().trim() })} />}</Field>
        <Field label="About you (optional)">{(id) => <textarea id={id} className="field" rows={3} maxLength={300} value={f.bio} onChange={(e) => set({ bio: e.target.value })} />}</Field>
        <Field label="City (optional)">{(id) => <input id={id} className="field" maxLength={60} value={f.city} onChange={(e) => set({ city: e.target.value })} placeholder="Hyderabad" />}</Field>
        <Check checked={f.showCity} onChange={(showCity) => set({ showCity })}>Show my city on my profile and use it to suggest people nearby</Check>
      </div></>}
      {f.step === 4 && <><Title>Before you come in</Title><div className="space-y-2 text-lg">
        <Check checked={adult} onChange={setAdult}>I’m 18 or older.</Check>
        <Check checked={terms} onChange={setTerms}>I accept the <Link to="/legal/terms" className="text-green underline">Terms</Link>, the <Link to="/legal/privacy" className="text-green underline">Privacy notice</Link> and the <Link to="/legal/guidelines" className="text-green underline">Community Guidelines</Link>.</Check>
      </div></>}
      <div className="mt-10 flex justify-between">
        {f.step ? <Button look="bare" onClick={() => set({ step: f.step - 1 })}>Back</Button> : <span />}
        <Button disabled={!ready} onClick={() => (f.step === 4 ? finish() : set({ step: f.step + 1 }))}>{f.step === 4 ? 'Enter KALA' : 'Continue'}</Button>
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
