import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Play, Plus } from 'lucide-react';
import { INTERESTS, type Happenings, type HomeSections } from '@kala/types';
import { ago, api, plural, useAct, useSession } from '../lib/api';
import { ChallengePanel, ChallengeRows, CollectionTile, Cover, PairTile, VideoTile, Wall } from '../components/cards';
import { ArtsNews, Happened, PostUpdate, Updates } from '../components/news';
import { sentence } from './Activity';
import { GuideCard } from '../components/Guide';
import { Tile } from '../components/Logo';
import { ShowcaseTile } from '../components/together';
import { EventRows, useEvents } from '../components/events';
import { TheatreTile } from './Theatres';
import { Perception } from '../components/Perception';
import { Suggestions } from '../components/Suggestions';
import { Avatar, Button, ButtonLink, Chip, Load, Page, Tip } from '../components/ui';

/** A section with nothing in it isn't shown. */
export const Section = ({ title, show, more, tip, children }: { title: string; show: number; more?: string; tip?: string; children: ReactNode }) => show ? (
  <section className="mb-14">
    <div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-xl sm:text-2xl leading-tight">{title}{tip && <Tip about={title}>{tip}</Tip>}</h2>{more && <Link to={more} className="shrink-0 py-2 font-medium text-green underline underline-offset-4">See all</Link>}</div>
    {children}
  </section>
) : null;

const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export function Home() {
  const { data: me } = useSession();
  const q = useQuery({ queryKey: ['home', me?.id], queryFn: () => api.home() });
  const { data: now } = useQuery({ queryKey: ['happenings', me?.id], queryFn: () => api.happenings() });
  const { data: videos } = useQuery({ queryKey: ['videos', me?.id], queryFn: () => api.videos() });
  const { data: events } = useEvents();
  const { data: theatres } = useQuery({ queryKey: ['theatres', me?.id], queryFn: () => api.theatres() });
  const clubs = theatres?.filter((t) => t.partOf && !t.role) ?? [];
  const { data: shows } = useQuery({ queryKey: ['showcases', me?.id], queryFn: () => api.showcases() });
  return (
    <Page>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="min-w-0 text-2xl sm:text-3xl leading-[1.2] break-words">{greeting()}, {me?.displayName}</h1>
        <div className="flex flex-wrap gap-2"><ButtonLink to="/upload"><Plus size={19} />Share something</ButtonLink><ButtonLink to="/watch" look="quiet"><Play size={18} />Watch</ButtonLink></div>
      </div>
      <Load q={q}>{(h) => <>
        <GuideCard />
        <LookFirst h={h} />
        <AskInterests />
        <div className="grid items-start gap-x-10 lg:grid-cols-[1.35fr_1fr]">
          <News now={now} admin={!!me?.isAdmin} />
          <ForYou />
        </div>
        <Section title="Coming up" show={events?.length ?? 0} more="/theatres?show=events"><EventRows es={events?.slice(0, 2) ?? []} /></Section>
        <Section title="Clubs to join" show={clubs.length} more="/theatres?show=clubs"><div className="rail grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">{clubs.slice(0, 3).map((c) => <TheatreTile key={c.id} t={c} />)}</div></Section>
        <Suggestions title="Three to say hello to" />
        <Section title={shows?.length === 1 ? 'A showcase is open' : 'Showcases open now'} show={shows?.length ?? 0}><div className={`rail grid gap-6 ${shows?.length === 1 ? '' : 'sm:grid-cols-2'}`}>{shows?.slice(0, 2).map((s) => <ShowcaseTile key={s.id} s={s} />)}</div></Section>
        {!h.challenges.length && <div className="mb-14 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-green-soft p-5 sm:p-6"><p className="max-w-xl text-base">{me?.isAdmin ? 'No challenge is running' : 'The next challenge is on its way'}</p><ButtonLink to="/challenges" look={me?.isAdmin ? 'primary' : 'quiet'}>{me?.isAdmin ? 'Start one' : 'Past challenges'}</ButtonLink></div>}
        <Section title={h.challenges.length === 1 ? 'Challenge running now' : 'Challenges running now'} show={h.challenges.length} more="/challenges">
          <ChallengePanel c={h.challenges[0]!} />
          {h.challenges.length > 1 && <div className="mt-5"><ChallengeRows cs={h.challenges.slice(1, 4)} /></div>}
        </Section>
        {now && <div className="grid items-start gap-x-10 lg:grid-cols-2">
          <Section title={h.theatres.length === 1 ? `At ${h.theatres[0]!.name}` : 'In your theatres and clubs'} show={h.theatres.length} more={h.theatres.length === 1 ? `/theatres/${h.theatres[0]!.id}` : '/theatres'}>
            {h.theatres.length > 1 && <div className="mb-3 flex flex-wrap gap-2">{h.theatres.slice(0, 5).map((t) => <Link key={t.id} to={`/theatres/${t.id}`} className="inline-flex min-h-11 max-w-full items-center rounded-full bg-ink px-4 font-medium text-white hover:bg-black"><span className="truncate">{t.name}</span></Link>)}</div>}
            {now.activity.length ? <Happened items={now.activity.slice(0, 5)} inside={h.theatres.length === 1} /> : <p className="text-base text-muted">Nothing yet</p>}
          </Section>
          {now.city ? <Section title={`Around ${now.city}`} show={1}>{now.around.length ? <Happened items={now.around.slice(0, 5)} /> : <p className="text-base text-muted">Nothing new</p>}</Section>
            : <Section title="Around you" show={1} tip="Add your city to see what’s happening nearby. You choose whether others see it."><ButtonLink to="/settings" look="quiet">Add your city</ButtonLink></Section>}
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
      <h2 className="mb-4 text-xl">What do you love?<Tip about="What you love">Choose a few, and KALA can introduce you to people who love the same things.</Tip></h2>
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
    <section id="look" className="mb-14 scroll-mt-20">
      <div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-xl sm:text-2xl leading-tight">Look at this one first</h2>{next && <button type="button" onClick={() => setLooked([...looked, next.id])} className="min-h-11 shrink-0 font-medium text-green underline underline-offset-4">Another one</button>}</div>
      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr] lg:gap-10">
        <div className="min-w-0"><Link to={`/w/${w.id}`} aria-label={`${w.title} by ${w.owner.displayName}`} className="hang block max-h-[30rem] overflow-hidden rounded-[4px] [&>*]:max-h-[30rem] [&>*]:object-cover"><Cover work={w} /></Link>
          <p className="mt-3 text-lg leading-snug title break-words"><Link to={`/w/${w.id}`}>{w.title}</Link></p><p className="text-muted"><Link to={`/u/${w.owner.username}`} className="hover:text-ink">{w.owner.displayName}</Link>, {w.discipline.toLowerCase()}</p></div>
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
        {now && (now.updates.length ? <Updates updates={now.updates.slice(0, 3)} /> : <p className="text-base text-muted">Nothing yet</p>)}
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
      {!ns?.length ? ns && <p className="text-base text-muted">Nothing yet</p>
        : <ul className="-mx-3 space-y-1">{ns.slice(0, 4).map((n) => { const s = sentence(n); return (
          <li key={n.id}><Link to={s.to} className={`flex items-center gap-3.5 rounded-xl px-3 py-2.5 ${n.read ? 'hover:bg-ink/5' : 'bg-green-soft'}`}>
            {n.actors[0] && <Avatar person={n.actors[0]} size={40} />}<span className="min-w-0 flex-1"><span className="line-clamp-2 leading-snug break-words">{s.text}</span><span className="text-base text-muted">{ago(n.createdAt)}</span></span>
          </Link></li>); })}</ul>}
    </Section>
  );
}

function Trending({ h, now }: { h: HomeSections; now?: Happenings }) {
  const works = h.trending.slice(0, 4), tags = now?.tags ?? [], theatres = now?.busyTheatres ?? [];
  if (!works.length && !tags.length && !theatres.length) return null;
  return (
    <section className="mb-14 rounded-3xl bg-ink p-5 text-white sm:p-9">
      <h2 className="text-xl sm:text-2xl leading-tight">Trending this week</h2>
      {works.length > 0 && <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4">{works.map((w) => (
        <li key={w.id} className="min-w-0"><Link to={`/w/${w.id}`} className="group block"><span className="block h-44 overflow-hidden rounded-xl text-ink sm:h-56 [&>*]:h-full [&>*]:object-cover"><Cover work={w} /></span><span className="mt-2.5 block truncate font-semibold group-hover:underline">{w.title}</span></Link><Link to={`/u/${w.owner.username}`} className="block truncate text-white/75 hover:text-white">{w.owner.displayName}</Link></li>))}
      </ul>}
      <div className="mt-8 grid gap-8 empty:hidden md:grid-cols-2">
        {theatres.length > 0 && <div className="min-w-0"><h3 className="text-lg">Busiest theatres and clubs</h3><ul className="mt-2 divide-y divide-white/15">{theatres.map((t) => <li key={t.id}><Link to={`/theatres/${t.id}`} className="flex min-h-14 items-center justify-between gap-4 py-2 hover:underline"><span className="min-w-0 truncate">{t.name}</span><span className="shrink-0 text-marigold">{plural(t.memberCount, 'member')}</span></Link></li>)}</ul></div>}
        {tags.length > 0 && <div className="min-w-0"><h3 className="text-lg">What people are sharing and saving</h3><div className="mt-4 flex flex-wrap gap-2">{tags.map((t) => <Link key={t.tag} to={`/discover?tab=works&q=${encodeURIComponent(`#${t.tag}`)}`} className="inline-flex min-h-11 items-center rounded-full border border-white/35 px-4 hover:bg-white/10">#{t.tag}</Link>)}</div></div>}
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
      <Tile letter={1} className="w-full max-sm:h-44 max-sm:bg-[#3a2a78] sm:h-full sm:bg-[#3a2a78]" />
      <div className="p-6 sm:p-9"><h2 className="text-xl sm:text-2xl leading-tight">The stage is ready</h2>
        <div className="mt-5 flex flex-wrap gap-2"><ButtonLink to="/upload">Share the first work</ButtonLink><ButtonLink to={h.theatres[0] ? `/theatres/${h.theatres[0].id}` : '/theatres'} look="quiet">{h.theatres[0] ? 'Invite people to your theatre' : 'Open a theatre'}</ButtonLink></div></div>
    </section>
  );
  return (
    <section className="mb-14">
      <div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-xl sm:text-2xl leading-tight">On the wall</h2>{now.more && <Link to={now.more} className="shrink-0 py-2 font-medium text-green underline underline-offset-4">See all</Link>}</div>
      {views.length > 1 && <div className="-mx-4 mb-7 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0 [&>*]:shrink-0">{views.map((v) => <Chip key={v.name} on={v === now} onClick={() => setChosen(v.name)}>{v.name}</Chip>)}</div>}
      <Wall key={now.name} works={now.works} />
    </section>
  );
}
