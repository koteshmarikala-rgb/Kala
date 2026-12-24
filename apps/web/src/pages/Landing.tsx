import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api, demo, keepArrival, signInProblem, useAct, useSession } from '../lib/api';
import { ChallengePanel, CollectionTile, Cover } from '../components/cards';
import { Button, ButtonLink, Field, Page, Title } from '../components/ui';

export function Landing() {
  const { data } = useQuery({ queryKey: ['featured'], queryFn: () => api.featured() });
  const { data: challenges } = useQuery({ queryKey: ['challenges', undefined], queryFn: () => api.challenges() });
  const { act } = useAct();
  const open = challenges?.filter((c) => c.state === 'open' && !c.theatre) ?? [];
  const hung = data?.works ?? [];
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
          <div aria-hidden className="grid h-[380px] grid-cols-3 gap-3 overflow-hidden sm:gap-4 lg:-mr-16 lg:h-[620px]">
            {[0, 1, 2].map((col) => <div key={col} className={`space-y-3 sm:space-y-4 ${col === 1 ? '-mt-14' : ''}`}>{hung.filter((_, i) => i % 3 === col).slice(0, 5).map((w) => <Link tabIndex={-1} key={w.id} to={`/w/${w.id}`} className="block overflow-hidden rounded-[4px]"><Cover work={w} /></Link>)}</div>)}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
        {open.length > 0 && <div className="mb-16 space-y-6">{open.map((c) => <ChallengePanel key={c.id} c={c} />)}</div>}
        <h2 className="max-w-2xl text-3xl font-semibold sm:text-4xl">Every person has a place. Every creation has an audience.</h2>
        <div className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {[['Take the stage', 'Share a photo, a song, a film or a few lines, with everyone or just with your theatre.'], ['Join the performance', 'Take on a challenge, or answer someone’s work with your own. Both stay linked and credited.'], ['Be the audience', 'Come to look and listen. You belong here without ever posting a thing.'], ['Build your collection', 'Keep what inspires you, in your own order, and meet people whose taste overlaps with yours.']].map(([t, b]) => <div key={t}><h3 className="text-2xl font-semibold">{t}</h3><p className="mt-2 text-lg text-muted">{b}</p></div>)}
        </div>
        <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">{data?.collections.map((c) => <CollectionTile key={c.id} c={c} />)}</div>
      </section>
      <section className="bg-terracotta">
        <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-14 sm:px-6 md:grid-cols-3">
          {[['Your work stays yours', 'KALA never trains AI on it and never sells your data. Delete it whenever you like.'], ['Taste, not follower counts', 'Popularity never decides who you’re shown. Shared interests and collections do.'], ['Real people moderate', 'Every report is read by a person who follows written rules.']].map(([t, b]) => <div key={t}><h2 className="text-2xl font-semibold">{t}</h2><p className="mt-2 text-lg">{b}</p></div>)}
        </div>
      </section>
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
    const result = await act(() => api.signIn(email, keepArrival(from)));
    setBusy(false);
    if (result === 'check_email') setSent(email.trim());
    if (result === 'signed_in') navigate((await api.session())?.onboarded ? from : '/welcome', { state: { from } });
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
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <Field label="Email" hint={demo && 'In this demo nothing is sent and nothing leaves your browser. Any address works, even a made-up one.'}>{(id) => <input id={id} type="email" autoComplete="email" required className="field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />}</Field>
        <Button type="submit" className="w-full" disabled={busy}>{demo ? 'Continue' : 'Email me a link'}</Button>
      </form>
      {me?.onboarded && <p className="mt-6 text-muted">You’re already signed in as {me.displayName}. <Link to="/" className="text-green underline">Go home</Link></p>}
    </Page>
  );
}
