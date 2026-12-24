import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Film, Lock, Play, Plus } from 'lucide-react';
import type { VideoCard } from '@kala/types';
import { credit } from '@kala/business-logic';
import { Names } from '../components/together';
import { track } from '@kala/analytics';
import { ago, api, useSession } from '../lib/api';
import { LikeButton } from '../components/cards';
import { Avatar, ButtonLink, Chip, Empty, Load, Page, Title } from '../components/ui';

/** The videos people have shared, with one on the big screen. */
export function Watch() {
  const { data: me } = useSession();
  const q = useQuery({ queryKey: ['videos', me?.id], queryFn: () => api.videos() });
  return (
    <Page>
      <div className="flex flex-wrap items-start justify-between gap-x-6"><Title sub="Performances, films and lessons, shared by people here.">Watch</Title><ButtonLink to="/upload" look="quiet" className="mb-7"><Plus size={18} />Share a video</ButtonLink></div>
      <Load q={q}>{(vs) => vs.length ? <Screen videos={vs} /> : <Empty title="The screen is free">Nobody has shared a video yet. Yours can be the first, up to 60 seconds long.</Empty>}</Load>
    </Page>
  );
}

const Poster = ({ v }: { v: VideoCard }) => (
  <span className="relative block aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-ink sm:w-40">
    {v.thumbUrl ? <img src={v.thumbUrl} alt="" loading="lazy" className="size-full object-cover" /> : <Film aria-hidden className="absolute inset-0 m-auto text-white/60" />}
    <span className="absolute right-1.5 bottom-1.5 flex size-7 items-center justify-center rounded-full bg-ink/80 text-white"><Play size={14} /></span>
  </span>
);

function Screen({ videos }: { videos: VideoCard[] }) {
  const [params, setParams] = useSearchParams(), [form, setForm] = useState('');
  const top = useRef<HTMLDivElement>(null), player = useRef<HTMLVideoElement>(null), chose = useRef(false);
  const now = videos.find((v) => v.id === params.get('v')) ?? videos[0]!;
  const forms = [...new Set(videos.map((v) => v.discipline))], list = videos.filter((v) => !form || v.discipline === form);
  // Starts by itself only when someone picked it. Nothing downloads before that, to save people's data.
  useEffect(() => { if (chose.current) { chose.current = false; player.current?.play().catch(() => {}); } }, [now.id]);
  const pick = (v: VideoCard) => {
    if (v.id === now.id) player.current?.play().catch(() => {}); else { chose.current = true; setParams({ v: v.id }, { replace: true, preventScrollReset: true }); }
    top.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1.7fr_1fr]">
      <div ref={top} className="min-w-0 scroll-mt-20 lg:sticky lg:top-24">
        <video key={now.id} ref={player} src={now.mediaUrl} poster={now.thumbUrl ?? undefined} preload="none" controls playsInline aria-label={now.title} onPlay={(e) => { if (e.currentTarget.currentTime < 0.5) track('video_play', { discipline: now.discipline }); }} className="aspect-video max-h-[74dvh] w-full rounded-2xl bg-[#171a18] object-contain" />
        <div className="mt-4 flex items-start gap-3">
          <Link to={`/u/${now.owner.username}`} tabIndex={-1} aria-hidden><Avatar person={now.owner} size={46} /></Link>
          <div className="min-w-0 flex-1"><h2 className="text-2xl leading-tight font-semibold break-words"><Link to={`/w/${now.id}`} className="hover:underline">{now.title}</Link></h2>
            <p className="mt-1 text-muted"><Names w={now} className="text-ink hover:underline" />, {ago(now.createdAt)}{now.theatre && <>, at <Link to={`/theatres/${now.theatre.id}`} className="text-ink hover:underline">{now.theatre.name}</Link></>}</p></div>
          <LikeButton work={now} />
        </div>
        {now.membersOnly && <p className="mt-3 flex items-center gap-1.5 text-muted"><Lock size={15} />Only members of its theatre can see this.</p>}
        {now.description && <p className="mt-3 text-lg break-words whitespace-pre-line">{now.description}</p>}
        <ButtonLink to={`/w/${now.id}`} look="soft" className="mt-4">Comments and more</ButtonLink>
      </div>
      <div className="min-w-0">
        {forms.length > 1 && <div className="mb-4 flex flex-wrap gap-2"><Chip on={!form} onClick={() => setForm('')}>All</Chip>{forms.map((f) => <Chip key={f} on={form === f} onClick={() => setForm(form === f ? '' : f)}>{f}</Chip>)}</div>}
        <ul className="-mx-2">{list.map((v) => (
          <li key={v.id}><button type="button" aria-pressed={v.id === now.id} aria-label={`Play ${v.title} by ${v.owner.displayName}`} onClick={() => pick(v)} className={`flex w-full items-center gap-4 rounded-xl p-2 text-left ${v.id === now.id ? 'bg-green-soft' : 'hover:bg-surface'}`}>
            <Poster v={v} /><span className="min-w-0"><span className="line-clamp-2 leading-snug font-semibold">{v.title}</span><span className="block truncate text-muted">{credit(v)}</span></span>
          </button></li>))}</ul>
      </div>
    </div>
  );
}
