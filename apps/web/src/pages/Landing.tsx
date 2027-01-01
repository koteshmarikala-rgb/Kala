import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api, demo, joiningWith, keepArrival, signInProblem, useAct, useSession } from '../lib/api';
import type { InterpretationPair, TheatreCard } from '@kala/types';
import { ChallengePanel, CollectionTile, Cover, PairTile, VideoTile } from '../components/cards';
import { Logo, Tile } from '../components/Logo';
import { Section } from './Home';
import { TheatreTile } from './Theatres';
import { Button, ButtonLink, Field, Page, Title } from '../components/ui';

/** Four ways in, each with its letter from the logo. */
function Ways({ pair }: { pair?: InterpretationPair }) {
  const ways: { title: string; text: string; go: string; to: string }[] = [
    { title: 'Perform', text: 'Put a photo, a song, a film or a poem on stage, for everyone or just for your theatre.', go: 'Take the stage', to: '/upload' },
    { title: 'Create', text: 'Take on a challenge. One idea, a few days, and any art form you like.', go: 'See the challenges', to: '/challenges' },
    { title: 'Interpret', text: 'Answer someone’s work with your own: a dance for a song, a poem for a photo. Both stay linked.', go: pair ? 'See one' : 'Join to try it', to: pair ? `/w/${pair.answer.id}` : '/signin' },
    { title: 'Discover', text: 'Come to look, listen and collect. You belong here without ever posting a thing.', go: 'Start watching', to: '/watch' },
  ];
  return (
    <ul className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{ways.map((w, i) => (
      <li key={w.title} className="flex">
        <Link to={w.to} className="hang group flex w-full overflow-hidden rounded-2xl bg-surface transition-transform duration-200 hover:-translate-y-1 max-sm:items-stretch sm:flex-col">
          <Tile letter={i as 0 | 1 | 2 | 3} className="w-28 shrink-0 self-start sm:w-full" />
          <span className="flex flex-1 flex-col p-4 sm:p-5"><h3 className="text-2xl font-semibold">{w.title}</h3><span className="mt-1.5 text-muted sm:text-lg sm:leading-snug">{w.text}</span><span className="mt-auto pt-3 font-medium text-green underline underline-offset-4">{w.go}</span></span>
        </Link>
      </li>))}
    </ul>
  );
}

/** A visitor's quickest reason to join is finding their own university or city here. */
function FindTheatre({ theatres }: { theatres: TheatreCard[] }) {
  const [find, setFind] = useState('');
  const word = find.trim().toLowerCase(), found = theatres.filter((t) => `${t.name} ${t.city}`.toLowerCase().includes(word));
  return (
    <section className="bg-ink text-white">
      <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <div><h2 className="text-3xl font-semibold sm:text-4xl">Is your university here?</h2><p className="mt-3 max-w-xl text-lg text-white/75">Each university, company, city or group of friends can have its own theatre, with its own people, stages and challenges.</p></div>
          {theatres.length > 3 && <input type="search" aria-label="Find a theatre by name or city" placeholder="Name or city" className="field !w-full text-ink sm:!w-80" value={find} onChange={(e) => setFind(e.target.value)} />}
        </div>
        {found.length > 0 && <div className="mt-9 grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-3 [&>a]:ring-1 [&>a]:ring-white/20">{found.slice(0, 3).map((t) => <TheatreTile key={t.id} t={t} />)}</div>}
        <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3"><ButtonLink to="/theatres" className="!bg-marigold !text-ink hover:!bg-[#f2d58d]">{word && !found.length ? 'Open the first one' : 'Open a theatre'}</ButtonLink>
          <p aria-live="polite" className="text-white/75">{word && !found.length ? `No theatre matches “${find.trim()}” yet.` : 'Can’t see yours? Any member can open one.'}</p></div>
      </div>
    </section>
  );
}

const WALL_FROM = 6; // With fewer works than this, the logo's own art fills the stage.

export function Landing() {
  const { data } = useQuery({ queryKey: ['featured'], queryFn: () => api.featured() });
  const { data: challenges } = useQuery({ queryKey: ['challenges', undefined], queryFn: () => api.challenges() });
  const { data: theatres } = useQuery({ queryKey: ['theatres', undefined], queryFn: () => api.theatres() });
  const { data: videos } = useQuery({ queryKey: ['videos', undefined], queryFn: () => api.videos() });
  const { act } = useAct();
  const open = challenges?.filter((c) => c.state === 'open') ?? [], main = open.find((c) => !c.theatre) ?? open[0];
  const hung = data?.works ?? [];
  const pairs = hung.flatMap((answer): InterpretationPair[] => { const original = hung.find((w) => w.id === answer.interprets?.id); return original ? [{ original, answer }] : []; });
  return (
    <>
      <section className="stage-light overflow-hidden bg-green text-white">
        <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.15fr]">
          <div className="pt-12 lg:py-24">
            <h1 className="max-w-[11ch] text-[clamp(2.55rem,11vw,3.5rem)] leading-[1.02] font-semibold tracking-[-0.055em] sm:text-[60px]">A theatre for creativity.</h1>
            <p className="mt-5 max-w-lg text-xl leading-[1.55] text-green-soft">A shared stage for universities, creative communities and collectives. Create, interpret, collaborate — or simply enjoy the show.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/signin" className="!bg-marigold !text-ink hover:!bg-[#f2d58d]">Join KALA</ButtonLink>
              <ButtonLink to="/theatres" look="bare" className="border border-white/50 !text-white hover:!bg-white/10">See the theatres</ButtonLink>
              {demo && <Button look="bare" className="border border-white/50 !text-white hover:!bg-white/10" onClick={() => act(() => demo!.actAs('ananya'), 'You are now Ananya, a sample photographer.')}>Look around as Ananya</Button>}
            </div>
          </div>
          {!data ? <div aria-hidden className="h-[380px] lg:h-[620px]" /> : hung.length >= WALL_FROM
            ? <div aria-hidden className="grid h-[380px] grid-cols-3 gap-3 overflow-hidden sm:gap-4 lg:-mr-16 lg:h-[620px]">
              {[0, 1, 2].map((col) => <div key={col} className={`space-y-3 sm:space-y-4 ${col === 1 ? '-mt-14' : ''}`}>{hung.filter((_, i) => i % 3 === col).slice(0, 5).map((w) => <Link tabIndex={-1} key={w.id} to={`/w/${w.id}`} className="block overflow-hidden rounded-[4px]"><Cover work={w} /></Link>)}</div>)}
            </div>
            : <div className="pb-12 lg:py-16"><Logo square className="mx-auto w-full max-w-[460px] rounded-[28px] shadow-[0_30px_70px_-20px_rgb(0_0_0/0.55)]" /></div>}
        </div>
      </section>
      <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
        {main && <section aria-label="On now" className="mb-16"><ChallengePanel c={main} />{open.length > 1 && <p className="mt-4"><Link to="/challenges" className="inline-flex min-h-11 items-center font-medium text-green underline underline-offset-4">See all {open.length} challenges running now</Link></p>}</section>}
        <h2 className="max-w-2xl text-3xl font-semibold sm:text-4xl">Every person has a place. Every creation has an audience.</h2>
        <Ways pair={pairs[0]} />
      </div>
      {theatres && <FindTheatre theatres={theatres} />}
      <div className="mx-auto max-w-[1200px] px-4 pt-16 pb-2 empty:hidden sm:px-6">
        <Section title="One work, answered with another" show={pairs.length}><div className="rail grid gap-x-6 gap-y-9 md:grid-cols-2">{pairs.slice(0, 2).map((p) => <PairTile key={p.answer.id} pair={p} />)}</div></Section>
        <Section title="Now showing" show={(videos?.length ?? 0) >= 3 ? 1 : 0} more="/watch"><div className="rail grid gap-6 sm:grid-cols-3">{videos?.slice(0, 3).map((v) => <VideoTile key={v.id} v={v} />)}</div></Section>
        <Section title="Collections, ranked by people who love them" show={data?.collections.length ?? 0}><div className="rail grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{data?.collections.slice(0, 4).map((c) => <CollectionTile key={c.id} c={c} />)}</div></Section>
      </div>
      <section className="bg-terracotta">
        <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-14 sm:px-6 md:grid-cols-3">
          {[['Your work stays yours', 'KALA never trains AI on it and never sells your data. Delete it whenever you like.'], ['Taste, not follower counts', 'Popularity never decides who you’re shown. Shared interests and collections do.'], ['Real people moderate', 'Every report is read by a person who follows written rules.']].map(([t, b]) => <div key={t}><h2 className="text-2xl font-semibold">{t}</h2><p className="mt-2 text-lg">{b}</p></div>)}
        </div>
      </section>
      <section className="px-4 py-20 text-center"><h2 className="text-4xl font-semibold tracking-[-0.04em] sm:text-[56px] sm:leading-[1.05]">Where art comes alive</h2><p className="mx-auto mt-4 max-w-md text-lg text-muted">Free to join, whether you make things or love what others make.</p><ButtonLink to="/signin" className="mt-7">Join KALA</ButtonLink></section>
    </>
  );
}

export function SignIn() {
  const [email, setEmail] = useState(''), [sent, setSent] = useState(''), [busy, setBusy] = useState(false);
  const { act } = useAct(), { data: me } = useSession(), navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  if (me && !demo) return <Navigate to={me.onboarded ? from : '/welcome'} replace state={{ from }} />;
  const send = async () => {
    setBusy(true);
    const result = await act(() => (joiningWith('email'), api.signIn(email, keepArrival(from))));
    setBusy(false);
    if (result === 'check_email') setSent(email.trim());
    if (result === 'signed_in') navigate((await api.session())?.onboarded ? from : '/welcome', { state: { from } });
  };
  const { data: google } = useQuery({ queryKey: ['google'], queryFn: () => api.googleReady(), staleTime: Infinity });
  const withGoogle = async () => {
    setBusy(true);
    if (await act(() => (joiningWith('google'), api.signInWithGoogle(keepArrival(from)))) === 'signed_in') navigate((await api.session())?.onboarded ? from : '/welcome', { state: { from } });
    setBusy(false);
  };
  if (sent) return (
    <Page narrow>
      <Title>Check your email</Title>
      <p className="text-lg">We sent a sign-in link to <strong className="break-all">{sent}</strong>. Open it on this device. It works once and expires after an hour.</p>
      <p className="mt-3 text-muted">Nothing after a few minutes? Look in your spam folder.</p>
      <div className="mt-6 flex flex-wrap gap-2"><Button look="quiet" disabled={busy} onClick={send}>Send it again</Button><Button look="bare" onClick={() => setSent('')}>Use another address</Button></div>
    </Page>
  );
  return (
    <Page narrow>
      <Title sub={demo ? 'No password needed. The live app will email you a sign-in link.' : 'No password needed. We’ll email you a link that signs you in.'}>Join or sign in</Title>
      {signInProblem && <p role="alert" className="mb-5 rounded-xl bg-marigold px-5 py-3">{signInProblem}</p>}
      {google && <>
        <Button look="quiet" className="w-full !min-h-12" disabled={busy} onClick={withGoogle}>
          <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
          Continue with Google
        </Button>
        <p className="my-5 flex items-center gap-4 text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or use your email</p>
      </>}
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <Field label="Email" hint={demo && 'In this demo nothing is sent and nothing leaves your browser. Any address works, even a made-up one.'}>{(id) => <input id={id} type="email" autoComplete="email" required className="field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />}</Field>
        <Button type="submit" className="w-full" disabled={busy}>{demo ? 'Continue' : 'Email me a link'}</Button>
      </form>
      {me?.onboarded && <p className="mt-6 text-muted">You’re already signed in as {me.displayName}. <Link to="/" className="text-green underline">Go home</Link></p>}
    </Page>
  );
}
