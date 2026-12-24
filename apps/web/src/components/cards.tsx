import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AudioLines, Heart, Layers, Lock, Play, Star, TextQuote } from 'lucide-react';
import type { ArtistCard, ChallengeCard, CollectionCard, InterpretationPair, VideoCard, WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, timing, useAct, useGate } from '../lib/api';
import { Avatar, Button, ButtonLink, Founding, IconButton } from './ui';
import { CollectSheet, ConnectDialog } from './dialogs';

/** `mini` is for places too small for words. */
export function Cover({ work, className = '', mini }: { work: WorkCard; className?: string; mini?: boolean }) {
  if (work.thumbUrl) return <img src={work.thumbUrl} alt={work.title} width={work.width} height={work.height} loading="lazy" className={`block h-auto w-full ${className}`} />;
  if (mini) return <span role="img" aria-label={work.title} className={`flex aspect-square w-full items-center justify-center ${work.mediaKind === 'text' ? 'bg-marigold' : 'bg-green text-white'} ${className}`}>{work.mediaKind === 'text' ? <TextQuote size={30} /> : <AudioLines size={30} />}</span>;
  if (work.mediaKind === 'text') return <span className={`block w-full overflow-hidden bg-surface p-5 ${className}`}><span className="line-clamp-[9] text-lg leading-snug whitespace-pre-line">{work.body}</span></span>;
  return (
    <span role="img" aria-label={work.title} className={`flex aspect-square w-full flex-col justify-between bg-green p-5 text-white ${className}`}>
      <AudioLines size={34} /><span className="line-clamp-3 text-2xl leading-tight font-semibold">{work.title}</span>
    </span>
  );
}

export function LikeButton({ work }: { work: WorkCard }) {
  const { act } = useAct(), gate = useGate();
  const toggle = () => gate(() => { if (!work.liked) track('like', {}); act(() => api.setLiked(work.id, !work.liked)); });
  return (
    <button type="button" aria-pressed={work.liked} aria-label={`${work.liked ? 'Unlike' : 'Like'} ${work.title}`} onClick={toggle} className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2 hover:bg-ink/5">
      <Heart size={20} className={work.liked ? 'fill-terracotta text-terracotta' : ''} />{work.likeCount > 0 && <span className="tabular-nums">{work.likeCount}</span>}
    </button>
  );
}

export const Picked = ({ work }: { work: WorkCard }) => <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-marigold px-2.5 py-0.5 text-sm font-medium whitespace-nowrap"><Star size={14} className="shrink-0" /><span className="truncate">Picked by {work.theatre?.name ?? 'KALA'}</span></span>;

/** `crop` gives every picture the same height, for works in a row. */
export function WorkTile({ work, crop, below }: { work: WorkCard; crop?: boolean; below?: (w: WorkCard) => ReactNode }) {
  const gate = useGate();
  const [collecting, setCollecting] = useState(false);
  return (
    <article className={crop ? 'min-w-0' : 'mb-8 break-inside-avoid'}>
      <Link to={`/w/${work.id}`} className={`hang relative block overflow-hidden rounded-[4px] transition-transform duration-200 hover:-translate-y-1 ${crop ? 'h-64 [&>*:first-child]:h-full [&>*:first-child]:object-cover' : ''}`}>
        <Cover work={work} />
        {(work.mediaKind === 'audio' || work.mediaKind === 'video') && work.thumbUrl && <span className="absolute right-2.5 bottom-2.5 flex size-9 items-center justify-center rounded-full bg-ink/80 text-white">{work.mediaKind === 'audio' ? <AudioLines size={18} /> : <Play size={17} />}</span>}
      </Link>
      <div className="mt-3 flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold tracking-normal"><Link to={`/w/${work.id}`}>{work.title}</Link>{work.membersOnly && <Lock size={14} aria-label="Members only" className="ml-1.5 inline text-muted" />}</h3>
          <Link to={`/u/${work.owner.username}`} className="block truncate text-muted hover:text-ink">{work.owner.displayName}</Link>
        </div>
        <div className="-mt-1.5 -mr-2 flex shrink-0">
          <LikeButton work={work} />
          <IconButton label={`Add ${work.title} to a collection`} onClick={() => gate(() => setCollecting(true))}><Layers size={20} className={work.collected ? 'fill-green-soft text-green' : ''} /></IconButton>
        </div>
      </div>
      {work.picked && <p className="mt-1"><Picked work={work} /></p>}
      {work.interprets && <p className="mt-0.5 text-[15px] text-muted">Interprets <Link to={`/w/${work.interprets.id}`} className="text-ink underline decoration-line underline-offset-2 hover:decoration-ink">{work.interprets.title}</Link></p>}
      {work.reason && <p className="mt-0.5 text-[15px] text-green">{work.reason}</p>}
      {below?.(work)}
      {collecting && <CollectSheet work={work} onClose={() => setCollecting(false)} />}
    </article>
  );
}

/** Keeps the order first shown while the list stays on screen, even if a like or a follow changes the ranking. */
function useSteady<T extends { id: string }>(items: T[]): T[] {
  const seen = useRef(new Map<string, number>());
  for (const x of items) if (!seen.current.has(x.id)) seen.current.set(x.id, seen.current.size);
  return [...items].sort((a, b) => seen.current.get(a.id)! - seen.current.get(b.id)!);
}

export const Wall = ({ works, wide, below }: { works: WorkCard[]; wide?: boolean; below?: (w: WorkCard) => ReactNode }) => (
  <div className={`columns-2 gap-4 sm:gap-6 md:columns-3 ${wide ? 'lg:columns-4' : ''}`}>{useSteady(works).map((w) => <WorkTile key={w.id} work={w} below={below} />)}</div>
);
export const People = ({ people, rail }: { people: ArtistCard[]; rail?: boolean }) => (
  <div className={`${rail ? 'rail' : ''} grid gap-6 sm:grid-cols-2 lg:grid-cols-3`}>{useSteady(people).map((a, i) => <ArtistTile key={a.id} person={a} position={i} />)}</div>
);

export function FollowButton({ person, source, look = 'soft' }: { person: ArtistCard; source: 'discover' | 'profile' | 'work' | 'onboarding'; look?: 'soft' | 'primary' }) {
  const { act } = useAct(), gate = useGate();
  const toggle = () => { if (!person.following) track('follow', { source }); act(() => api.setFollowing(person.id, !person.following)); };
  return <Button look={person.following ? 'quiet' : look} aria-pressed={person.following} onClick={() => (source === 'onboarding' ? toggle() : gate(toggle))}>{person.following ? 'Following' : 'Follow'}</Button>;
}

export function ArtistTile({ person, position = 0 }: { person: ArtistCard; position?: number }) {
  const { act } = useAct(), gate = useGate();
  const [connecting, setConnecting] = useState(false);
  const covers = person.recentWorks.filter((w) => w.thumbUrl);
  return (
    <article className="hang flex flex-col overflow-hidden rounded-2xl bg-surface">
      <Link to={`/u/${person.username}`} tabIndex={-1} aria-hidden className="grid h-40 grid-cols-3 gap-0.5 bg-green-soft" onClick={() => track('recommendation_click', { kind: 'artist', position })}>
        {covers.map((w, i) => <img key={w.id} src={w.thumbUrl!} alt="" loading="lazy" className={`h-40 w-full object-cover ${covers.length === 1 ? 'col-span-3' : covers.length === 2 && i === 0 ? 'col-span-2' : ''}`} />)}
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-3">
          <Avatar person={person} size={46} />
          <div className="min-w-0"><h3 className="truncate text-lg font-semibold"><Link to={`/u/${person.username}`}>{person.displayName}</Link></h3><p className="truncate text-muted">{[person.disciplines[0], person.city].filter(Boolean).join(', ')}</p></div>
        </div>
        {person.isFounding && <p className="mt-3"><Founding /></p>}
        {person.reasons[0] ? <p className="mt-3 text-green">{person.reasons[0]}</p> : <p className="mt-3 line-clamp-2 text-muted">{person.bio}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
          <FollowButton person={person} source="discover" />
          {person.connection === 'none' ? <Button look="bare" onClick={() => gate(() => setConnecting(true))}>Connect</Button> : <span className="px-3 text-muted">{person.connection === 'connected' ? 'Connected' : person.connection === 'outgoing' ? 'Request sent' : <Link className="underline" to="/connections">Answer request</Link>}</span>}
        </div>
        {person.reasons.length > 0 && <button type="button" className="mt-1 min-h-11 self-start text-[15px] text-muted underline" onClick={() => act(() => api.notInterested(person.id), `You’ll see less like ${person.displayName}.`)}>Not interested</button>}
      </div>
      {connecting && <ConnectDialog person={person} source="discover" onClose={() => setConnecting(false)} />}
    </article>
  );
}

export function CollectionTile({ c, showOwner = true, position = 0 }: { c: CollectionCard; showOwner?: boolean; position?: number }) {
  const [first, ...rest] = c.covers;
  return (
    <article>
      <Link to={`/c/${c.id}`} onClick={() => c.reason && track('recommendation_click', { kind: 'collection', position })} className="hang block overflow-hidden rounded-xl transition-transform duration-200 hover:-translate-y-1">
        <span className="grid h-56 grid-cols-3 grid-rows-2 gap-1 bg-surface">
          {first ? <img src={first} alt="" loading="lazy" className={`h-full min-h-0 w-full object-cover ${rest.length ? 'col-span-2 row-span-2' : 'col-span-3 row-span-2'}`} /> : <span className="col-span-3 row-span-2 flex items-center justify-center bg-green-soft text-green"><Layers size={36} /></span>}
          {rest.map((u, i) => <img key={i} src={u} alt="" loading="lazy" className={`h-full min-h-0 w-full object-cover ${rest.length === 1 ? 'row-span-2' : ''}`} />)}
        </span>
      </Link>
      <h3 className="mt-3 flex items-center gap-2 text-lg leading-snug font-semibold"><Link to={`/c/${c.id}`}>{c.title}</Link>{!c.isPublic && <Lock size={16} aria-label="Private" className="shrink-0 text-muted" />}</h3>
      <p className="text-muted">{plural(c.count, 'work')}{showOwner && <>, ranked by <Link to={`/u/${c.owner.username}`} className="hover:text-ink">{c.owner.displayName}</Link></>}</p>
      {c.reason && <p className="text-[15px] text-green">{c.reason}</p>}
    </article>
  );
}

/** The current challenge, large. `inside` leaves out the name of the theatre it's in, and `stacked` is for narrow places. */
export function ChallengePanel({ c, inside, stacked }: { c: ChallengeCard; inside?: boolean; stacked?: boolean }) {
  return (
    <article className={`grid overflow-hidden rounded-2xl bg-terracotta text-ink ${stacked ? '' : 'md:grid-cols-[1.2fr_1fr]'}`}>
      <div className="flex flex-col items-start p-6 sm:p-9">
        <p className="font-medium">{c.theatre && !inside ? <><Link to={`/theatres/${c.theatre.id}`} className="underline underline-offset-4">{c.theatre.name}</Link> challenge</> : 'Challenge'}, {timing(c)}</p>
        <h2 className="mt-2 text-[32px] leading-[1.05] font-semibold break-words sm:text-[44px]"><Link to={`/challenges/${c.id}`}>{c.title}</Link></h2>
        {c.brief && <p className="mt-3 line-clamp-4 max-w-xl text-lg">{c.brief}</p>}
        <div className="mt-6 flex flex-wrap gap-2">
          {c.canEnter && <ButtonLink to={`/upload/challenge/${c.id}`} className="!bg-ink !text-canvas hover:!bg-black">{c.entered ? 'Add another' : 'Take part'}</ButtonLink>}
          <ButtonLink to={`/challenges/${c.id}`} look="quiet" className="!border-transparent">{c.entryCount ? `See ${plural(c.entryCount, 'answer')}` : 'Read more'}</ButtonLink>
        </div>
      </div>
      {c.covers.length > 0 && <Link to={`/challenges/${c.id}`} tabIndex={-1} aria-hidden className={`grid h-48 auto-cols-fr grid-flow-col gap-1 ${stacked ? '' : 'md:h-full md:min-h-80'}`}>
        {c.covers.map((u, i) => <span key={i} className="relative block"><img src={u} alt="" className="absolute inset-0 size-full object-cover" /></span>)}
      </Link>}
    </article>
  );
}

/** A work beside the one that answers it. */
export function PairTile({ pair: { original, answer } }: { pair: InterpretationPair }) {
  const half = (w: WorkCard) => <Link to={`/w/${w.id}`} className="block h-60 min-w-0 overflow-hidden sm:h-72 [&>*]:h-full [&>*]:object-cover"><Cover work={w} /></Link>;
  return (
    <article>
      <div className="hang grid grid-cols-2 gap-1 overflow-hidden rounded-[4px]">{half(original)}{half(answer)}</div>
      <h3 className="mt-3 text-lg leading-snug font-semibold">{original.discipline === answer.discipline ? original.discipline : `${original.discipline}, answered with ${answer.discipline.toLowerCase()}`}</h3>
      <p className="text-muted"><Link to={`/u/${answer.owner.username}`} className="text-ink hover:underline">{answer.owner.displayName}</Link> interpreted <Link to={`/w/${original.id}`} className="text-ink hover:underline">“{original.title}”</Link> by {original.owner.displayName}</p>
    </article>
  );
}

/** Opens the video on the big screen in Watch. */
export const VideoTile = ({ v }: { v: VideoCard }) => (
  <article>
    <Link to={`/watch?v=${v.id}`} aria-label={`Watch ${v.title}`} className="hang relative block aspect-video overflow-hidden rounded-xl bg-ink transition-transform duration-200 hover:-translate-y-1">
      {v.thumbUrl && <img src={v.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />}
      <span className="absolute right-3 bottom-3 flex size-11 items-center justify-center rounded-full bg-ink/80 text-white"><Play size={20} /></span>
    </Link>
    <h3 className="mt-3 truncate text-lg font-semibold"><Link to={`/watch?v=${v.id}`}>{v.title}</Link></h3>
    <p className="truncate text-muted"><Link to={`/u/${v.owner.username}`} className="hover:text-ink">{v.owner.displayName}</Link>, {v.discipline.toLowerCase()}</p>
  </article>
);

export const ChallengeRows = ({ cs, inside }: { cs: ChallengeCard[]; inside?: boolean }) => (
  <ul className="divide-y divide-line border-y border-line">{cs.map((c) => (
    <li key={c.id}><Link to={`/challenges/${c.id}`} className="flex items-center gap-4 py-4 hover:bg-surface sm:px-3">
      <span className="min-w-0 flex-1"><span className="block text-xl font-semibold">{c.title}</span><span className="text-muted">{timing(c)}{c.theatre && !inside && `, ${c.theatre.name}`}{c.state === 'ended' && `, ${plural(c.entryCount, 'entry', 'entries')}`}</span></span>
      <span className="flex shrink-0 gap-1.5">{c.covers.map((u, i) => <img key={i} src={u} alt="" loading="lazy" className={`size-16 rounded-[4px] object-cover ${i ? 'hidden sm:block' : ''}`} />)}</span>
    </Link></li>))}
  </ul>
);
