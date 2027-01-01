import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Check, Play, Plus } from 'lucide-react';
import { INTERESTS, type Happenings, type HomeSections } from '@kala/types';
import { ago, api, plural, useAct, useSession } from '../lib/api';
import { ChallengePanel, ChallengeRows, CollectionTile, Cover, PairTile, VideoTile, Wall } from '../components/cards';
import { ArtsNews, Happened, PostUpdate, Updates } from '../components/news';
import { sentence } from './Activity';
import { Tile } from '../components/Logo';
import { ShowcaseTile } from '../components/together';
import { Perception } from '../components/Perception';
import { Suggestions } from '../components/Suggestions';
import { Avatar, Button, ButtonLink, Chip, Load, Page } from '../components/ui';

/** A section with nothing in it isn't shown. */
export const Section = ({ title, show, more, children }: { title: string; show: number; more?: string; children: ReactNode }) => show ? (
  <section className="mb-14">
    <div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-[28px] leading-tight font-semibold">{title}</h2>{more && <Link to={more} className="shrink-0 py-2 font-medium text-green underline underline-offset-4">See all</Link>}</div>
    {children}
  </section>
) : null;

const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export function Home() {
  const { data: me } = useSession();
  const q = useQuery({ queryKey: ['home', me?.id], queryFn: () => api.home() });
  const { data: now } = useQuery({ queryKey: ['happenings', me?.id], queryFn: () => api.happenings() });
  const { data: videos } = useQuery({ queryKey: ['videos', me?.id], queryFn: () => api.videos() });
  const { data: shows } = useQuery({ queryKey: ['showcases', me?.id], queryFn: () => api.showcases() });
  return (
    <Page>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="min-w-0 text-[34px] leading-[1.08] font-semibold break-words sm:text-[42px]">{greeting()}, {me?.displayName}</h1>
        <div className="flex flex-wrap gap-2"><ButtonLink to="/upload"><Plus size={19} />Share something</ButtonLink><ButtonLink to="/watch" look="quiet"><Play size={18} />Watch</ButtonLink></div>
      </div>
      <Load q={q}>{(h) => <>
        <FirstSteps h={h} />
        <LookFirst h={h} />
        <AskInterests />
        <div className="grid items-start gap-x-10 lg:grid-cols-[1.35fr_1fr]">
          <News now={now} admin={!!me?.isAdmin} />
          <ForYou />
        </div>
        <Suggestions title="Three to say hello to" />
        <Section title={shows?.length === 1 ? 'A showcase is open' : 'Showcases open now'} show={shows?.length ?? 0}><div className={`rail grid gap-6 ${shows?.length === 1 ? '' : 'sm:grid-cols-2'}`}>{shows?.slice(0, 2).map((s) => <ShowcaseTile key={s.id} s={s} />)}</div></Section>
        {!h.challenges.length && <div className="mb-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-green-soft p-5 sm:p-6"><p className="max-w-xl text-lg">{me?.isAdmin ? 'No challenge is running. A new one each week gives people a reason to come back.' : 'The next challenge is on its way. Until then, see what people made for the last ones.'}</p><ButtonLink to="/challenges" look={me?.isAdmin ? 'primary' : 'quiet'}>{me?.isAdmin ? 'Start one' : 'Past challenges'}</ButtonLink></div>}
        <Section title={h.challenges.length === 1 ? 'Challenge running now' : 'Challenges running now'} show={h.challenges.length} more="/challenges">
          <ChallengePanel c={h.challenges[0]!} />
          {h.challenges.length > 1 && <div className="mt-5"><ChallengeRows cs={h.challenges.slice(1, 4)} /></div>}
        </Section>
        {now && <div className="grid items-start gap-x-10 lg:grid-cols-2">
          <Section title={h.theatres.length === 1 ? `At ${h.theatres[0]!.name}` : 'In your theatres and clubs'} show={h.theatres.length} more={h.theatres.length === 1 ? `/theatres/${h.theatres[0]!.id}` : '/theatres'}>
            {h.theatres.length > 1 && <div className="mb-3 flex flex-wrap gap-2">{h.theatres.slice(0, 5).map((t) => <Link key={t.id} to={`/theatres/${t.id}`} className="inline-flex min-h-11 max-w-full items-center rounded-full bg-ink px-4 font-medium text-white hover:bg-black"><span className="truncate">{t.name}</span></Link>)}</div>}
            {now.activity.length ? <Happened items={now.activity.slice(0, 5)} inside={h.theatres.length === 1} /> : <p className="text-lg text-muted">Quiet for now. New work, challenges and members will show up here.</p>}
          </Section>
          {now.city ? <Section title={`Around ${now.city}`} show={1}>{now.around.length ? <Happened items={now.around.slice(0, 5)} /> : <p className="text-lg text-muted">Nothing new outside your own theatres in the past two weeks.</p>}</Section>
            : <Section title="Around you" show={1}><p className="text-lg text-muted">Add your city to see what’s happening nearby. You choose whether others see it.</p><ButtonLink to="/settings" look="quiet" className="mt-4">Add your city</ButtonLink></Section>}
        </div>}
        <Trending h={h} now={now} />
        <Section title="From the arts world" show={now?.news.length ?? 0}>{now && <ArtsNews news={now.news.slice(0, 3)} />}</Section>
        <TheWall h={h} />
        <Section title="One work, answered with another" show={h.interpretations.length}><div className="rail grid gap-x-6 gap-y-9 md:grid-cols-2">{h.interpretations.slice(0, 2).map((p) => <PairTile key={p.answer.id} pair={p} />)}</div></Section>
        <Section title="Now showing" show={videos?.length ?? 0} more="/watch"><div className="rail grid gap-6 sm:grid-cols-3">{videos?.slice(0, 3).map((v) => <VideoTile key={v.id} v={v} />)}</div></Section>
        <Section title="Collections you may love" show={h.collections.length} more="/discover?tab=collections"><div className="rail grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{h.collections.map((c, i) => <CollectionTile key={c.id} c={c} position={i} />)}</div></Section>
      </>}</Load>
    </Page>
  );
}

/** Joining doesn't ask for interests, so Home does, once there has been something to see. */
function AskInterests() {
  const { data: me } = useSession(), { act } = useAct();
  const [picked, setPicked] = useState<string[]>([]), [later, setLater] = useState(() => { try { return localStorage.getItem('kala-interests-later') === me?.id; } catch { return false; } });
  if (!me || me.interests.length > 0 || later) return null;
  return (
    <section aria-label="What you love" className="mb-14 rounded-2xl bg-surface p-5 sm:p-6">
      <h2 className="text-2xl font-semibold">What do you keep coming back to?</h2>
      <p className="mt-1 mb-4 text-muted">Choose a few, and KALA can introduce you to people who love the same things.</p>
      <div className="flex flex-wrap gap-2">{INTERESTS.map((x) => <Chip key={x} on={picked.includes(x)} onClick={() => setPicked((p) => (p.includes(x) ? p.filter((y) => y !== x) : [...p, x]))}>{x}</Chip>)}</div>
      <div className="mt-5 flex flex-wrap gap-2"><Button disabled={!picked.length} onClick={() => act(() => api.updateProfile({ interests: picked }), 'Saved. Your suggestions will follow.')}>Save</Button><Button look="bare" onClick={() => { setLater(true); try { localStorage.setItem('kala-interests-later', me.id); } catch { /* storage refused */ } }}>Not now</Button></div>
    </section>
  );
}

/** One work to look at properly. Anyone can answer, and nobody has to post anything of their own. */
function LookFirst({ h }: { h: HomeSections }) {
  const { data: me } = useSession();
  const [looked, setLooked] = useState<string[]>([]);
  const waiting = [...h.forYou, ...h.newArtists, ...h.trending].filter((w) => !w.answered && ![w.owner, ...w.makers].some((p) => p.id === me?.id));
  const left = waiting.filter((w) => !looked.includes(w.id)), next = left.find((w) => w.hasMeaning) ?? left[0];
  // Stays on the same work once it's answered, so the artist's words can be read.
  const shown = looked.at(-1) ?? next?.id;
  const { data: w } = useQuery({ queryKey: ['work', shown, me?.id], queryFn: () => api.work(shown!), enabled: !!shown });
  useEffect(() => { if (!looked.length && shown) setLooked([shown]); }, [looked, shown]);
  if (!w) return null;
  return (
    <section className="mb-14">
      <div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-[28px] leading-tight font-semibold">Look at this one first</h2>{next && <button type="button" onClick={() => setLooked([...looked, next.id])} className="min-h-11 shrink-0 font-medium text-green underline underline-offset-4">Another one</button>}</div>
      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr] lg:gap-10">
        <div className="min-w-0"><Link to={`/w/${w.id}`} aria-label={`${w.title} by ${w.owner.displayName}`} className="hang block max-h-[30rem] overflow-hidden rounded-[4px] [&>*]:max-h-[30rem] [&>*]:object-cover"><Cover work={w} /></Link>
          <p className="mt-3 text-xl leading-snug font-semibold break-words"><Link to={`/w/${w.id}`}>{w.title}</Link></p><p className="text-muted"><Link to={`/u/${w.owner.username}`} className="hover:text-ink">{w.owner.displayName}</Link>, {w.discipline.toLowerCase()}</p></div>
        <div className="min-w-0" key={w.id}><Perception w={w} from="home" /></div>
      </div>
    </section>
  );
}

/** Announcements from the member's theatres and from KALA. Moderators post KALA's from here. */
function News({ now, admin }: { now?: Happenings; admin: boolean }) {
  const [open, setOpen] = useState<'update' | 'news' | null>(null);
  return (
    <Section title="News and updates" show={1}>
      <div className="rounded-2xl bg-surface p-5 sm:p-6">
        {now && (now.updates.length ? <Updates updates={now.updates.slice(0, 3)} /> : <p className="text-lg text-muted">No announcements yet. When your theatres or KALA have news, it’s here.</p>)}
        {admin && <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-5"><Button look="soft" onClick={() => setOpen('update')}>Post KALA news</Button><Button look="quiet" onClick={() => setOpen('news')}>Share arts news</Button></div>}
      </div>
      {open && <PostUpdate kind={open} onClose={() => setOpen(null)} />}
    </Section>
  );
}

/** The latest notifications. Looking at them here doesn't mark them as read; opening the full list does. */
function ForYou() {
  const { data: me } = useSession();
  const { data: ns } = useQuery({ queryKey: ['notifications', me?.id], queryFn: () => api.notifications(), staleTime: 0 });
  return (
    <Section title="New for you" show={1} more={ns?.length ? '/notifications' : undefined}>
      {!ns?.length ? ns && <p className="text-lg text-muted">When someone follows you or responds to your work, you’ll see it here.</p>
        : <ul className="-mx-3 space-y-1">{ns.slice(0, 4).map((n) => { const s = sentence(n); return (
          <li key={n.id}><Link to={s.to} className={`flex items-center gap-3.5 rounded-xl px-3 py-2.5 ${n.read ? 'hover:bg-ink/5' : 'bg-green-soft'}`}>
            {n.actors[0] && <Avatar person={n.actors[0]} size={40} />}<span className="min-w-0 flex-1"><span className="line-clamp-2 leading-snug break-words">{s.text}</span><span className="text-[15px] text-muted">{ago(n.createdAt)}</span></span>
          </Link></li>); })}</ul>}
    </Section>
  );
}

function Trending({ h, now }: { h: HomeSections; now?: Happenings }) {
  const works = h.trending.slice(0, 4), tags = now?.tags ?? [], theatres = now?.busyTheatres ?? [];
  if (!works.length && !tags.length && !theatres.length) return null;
  return (
    <section className="mb-14 rounded-3xl bg-ink p-5 text-white sm:p-9">
      <h2 className="text-[28px] leading-tight font-semibold">Trending this week</h2>
      {works.length > 0 && <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4">{works.map((w) => (
        <li key={w.id} className="min-w-0"><Link to={`/w/${w.id}`} className="group block"><span className="block h-44 overflow-hidden rounded-xl text-ink sm:h-56 [&>*]:h-full [&>*]:object-cover"><Cover work={w} /></span><span className="mt-2.5 block truncate font-semibold group-hover:underline">{w.title}</span></Link><Link to={`/u/${w.owner.username}`} className="block truncate text-white/75 hover:text-white">{w.owner.displayName}</Link></li>))}
      </ul>}
      <div className="mt-8 grid gap-8 empty:hidden md:grid-cols-2">
        {theatres.length > 0 && <div className="min-w-0"><h3 className="text-lg font-semibold">Busiest theatres and clubs</h3><ul className="mt-2 divide-y divide-white/15">{theatres.map((t) => <li key={t.id}><Link to={`/theatres/${t.id}`} className="flex min-h-14 items-center justify-between gap-4 py-2 hover:underline"><span className="min-w-0 truncate">{t.name}</span><span className="shrink-0 text-marigold">{plural(t.memberCount, 'member')}</span></Link></li>)}</ul></div>}
        {tags.length > 0 && <div className="min-w-0"><h3 className="text-lg font-semibold">What people are sharing and saving</h3><div className="mt-4 flex flex-wrap gap-2">{tags.map((t) => <Link key={t.tag} to={`/discover?tab=works&q=${encodeURIComponent(`#${t.tag}`)}`} className="inline-flex min-h-11 items-center rounded-full border border-white/35 px-4 hover:bg-white/10">#{t.tag}</Link>)}</div></div>}
      </div>
    </section>
  );
}

/** One wall with several ways to look at it, so that the same work isn't repeated down the page. */
function TheWall({ h }: { h: HomeSections }) {
  const [chosen, setChosen] = useState('For you');
  const views = [
    { name: 'For you', works: h.forYou, more: '/discover?tab=works' },
    { name: h.theatres.length === 1 ? h.theatres[0]!.name : 'Your theatres', works: h.fromTheatres, more: h.theatres.length === 1 ? `/theatres/${h.theatres[0]!.id}` : '/theatres' },
    { name: 'People you follow', works: h.following },
    { name: 'New members', works: h.newArtists },
  ].filter((v) => v.works.length);
  const now = views.find((v) => v.name === chosen) ?? views[0];
  if (!now) return (
    <section className="mb-14 grid overflow-hidden rounded-2xl bg-surface sm:grid-cols-[220px_1fr]">
      <Tile letter={1} className="w-full max-sm:h-44 max-sm:bg-[#231b52] sm:h-full sm:bg-[#231b52]" />
      <div className="p-6 sm:p-9"><h2 className="text-[28px] leading-tight font-semibold">The stage is ready</h2><p className="mt-2 max-w-xl text-lg text-muted">New work will hang here as people share it. Go first, or bring in someone whose work you’d love to see.</p>
        <div className="mt-5 flex flex-wrap gap-2"><ButtonLink to="/upload">Share the first work</ButtonLink><ButtonLink to={h.theatres[0] ? `/theatres/${h.theatres[0].id}` : '/theatres'} look="quiet">{h.theatres[0] ? 'Invite people to your theatre' : 'Open a theatre'}</ButtonLink></div></div>
    </section>
  );
  return (
    <section className="mb-14">
      <div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-[28px] leading-tight font-semibold">On the wall</h2>{now.more && <Link to={now.more} className="shrink-0 py-2 font-medium text-green underline underline-offset-4">See all</Link>}</div>
      {views.length > 1 && <div className="-mx-4 mb-7 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0 [&>*]:shrink-0">{views.map((v) => <Chip key={v.name} on={v === now} onClick={() => setChosen(v.name)}>{v.name}</Chip>)}</div>}
      <Wall key={now.name} works={now.works} />
    </section>
  );
}

const HIDDEN = 'kala-first-steps-hidden';
/** For new members, until they've done all of it or put it away. Nothing here asks anyone to post. */
function FirstSteps({ h }: { h: HomeSections }) {
  const { data: me } = useSession();
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDDEN) === me?.id; } catch { return false; } });
  const on = !!me && !hidden;
  const profile = useQuery({ queryKey: ['profile', me?.username, me?.id], queryFn: () => api.profile(me!.username), enabled: on });
  const mine = useQuery({ queryKey: ['my-collections', me?.id], queryFn: () => api.myCollections(), enabled: on });
  if (!on || !profile.data || !mine.data) return null;
  const steps: { letter: 0 | 1 | 2 | 3; done: boolean; title: string; text: string; to: string }[] = [
    { letter: 1, done: h.theatres.length > 0, title: 'Find your theatre', text: 'Your university, city or friends.', to: '/theatres' },
    { letter: 0, done: profile.data.followingCount >= 3, title: 'Follow three people', text: 'Their new work comes to you.', to: '/discover' },
    { letter: 3, done: mine.data.some((c) => c.count > 0 && !c.theatreId), title: 'Collect a work you love', text: 'Start a list in your own order.', to: '/discover?tab=works' },
  ];
  const left = steps.filter((s) => !s.done).length;
  if (!left) return null;
  const hide = () => { setHidden(true); try { localStorage.setItem(HIDDEN, me.id); } catch { /* storage refused */ } };
  return (
    <section className="mb-14">
      <div className="mb-4 flex items-baseline justify-between gap-4"><h2 className="text-[28px] leading-tight font-semibold">Settle in</h2><button type="button" onClick={hide} className="min-h-11 shrink-0 text-muted underline underline-offset-4">Hide this</button></div>
      <ul className="grid gap-4 md:grid-cols-3">{steps.map((s) => (
        <li key={s.title}><Link to={s.to} className={`flex h-full items-center gap-4 rounded-2xl p-3 pr-5 ${s.done ? 'bg-green-soft' : 'hang bg-surface'}`}>
          {s.done ? <span className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-green text-white"><Check size={28} aria-hidden /></span> : <Tile letter={s.letter} className="size-16 shrink-0 rounded-xl" />}
          <span className="min-w-0"><span className="block text-lg leading-snug font-semibold">{s.title}</span><span className="block text-muted">{s.done ? 'Done' : s.text}</span></span>
        </Link></li>))}
      </ul>
    </section>
  );
}
