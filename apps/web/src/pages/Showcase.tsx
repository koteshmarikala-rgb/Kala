import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, Eye, Pencil, Share2, Trash2 } from 'lucide-react';
import type { ShowcaseDetail } from '@kala/types';
import { api, plural, useAct, useSession, useShare } from '../lib/api';
import { LikeButton } from '../components/cards';
import { Names, ShowcaseForm, showDates } from '../components/together';
import { Media } from '../components/Media';
import { Button, ButtonLink, Confirm, IconButton, Load, Page } from '../components/ui';

export function ShowcasePage() {
  const { id = '' } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['showcase', id, me?.id], queryFn: () => api.showcase(id) });
  return q.data ? <Walk key={q.data.id} s={q.data} /> : <Page><Load q={q}>{() => null}</Load></Page>;
}

/** Each room has its own wall colour, so that walking on feels like entering the next one. */
const WALLS = ['bg-ink', 'bg-[#231b52]', 'bg-green-deep', 'bg-[#4a2119]'];
const LIGHT = 'border border-white/50 !text-white hover:!bg-white/10', GOLD = '!bg-marigold !text-ink hover:!bg-[#f2d58d]';

function Walk({ s }: { s: ShowcaseDetail }) {
  const { data: me } = useSession(), { act } = useAct(), share = useShare(), navigate = useNavigate();
  const [open, setOpen] = useState<'edit' | 'delete' | string | null>(null), close = () => setOpen(null);
  const enter = () => document.getElementById('room-1')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const people = [...new Map(s.rooms.flatMap(({ work: w }) => [w.owner, ...w.makers]).map((p) => [p.id, p])).values()];
  const shareIt = () => share('theatre', `/showcases/${s.id}`, s.title);
  return (
    <article className="text-white">
      <header className="stage-light flex min-h-[78dvh] flex-col justify-center px-5 py-16 sm:px-10">
        <div className="mx-auto w-full max-w-[1200px]">
          <p className="text-lg text-marigold">{s.theatre && <>A showcase at <Link to={`/theatres/${s.theatre.id}`} className="underline underline-offset-4">{s.theatre.name}</Link></>}</p>
          <h1 className="mt-3 max-w-4xl text-[46px] leading-[1.02] font-semibold break-words sm:text-[84px]">{s.title}</h1>
          {s.statement && <p className="mt-6 max-w-2xl text-xl leading-relaxed break-words whitespace-pre-line text-white/90">{s.statement}</p>}
          <p className="mt-6 text-white/80">{showDates(s)}. {plural(s.count, 'work')} by {plural(people.length, 'person', 'people')}.</p>
          <div className="mt-8 flex flex-wrap items-center gap-2">
            {s.rooms.length > 0 && <Button className={GOLD} onClick={enter}>Walk in<ArrowDown size={18} /></Button>}
            {s.state !== 'planned' && <Button look="bare" className={LIGHT} onClick={shareIt}><Share2 size={18} />Share</Button>}
            {s.canManage && <><IconButton label="Edit showcase" className="hover:!bg-white/10" onClick={() => setOpen('edit')}><Pencil size={20} /></IconButton><IconButton label="Delete showcase" className="hover:!bg-white/10" onClick={() => setOpen('delete')}><Trash2 size={20} /></IconButton></>}
          </div>
        </div>
      </header>
      {s.rooms.map(({ work: w, mediaUrl, label }, i) => (
        <section key={w.id} id={`room-${i + 1}`} aria-label={w.title} className={`scroll-mt-16 px-5 py-14 sm:px-10 sm:py-24 ${WALLS[i % WALLS.length]}`}>
          <div className={`mx-auto grid max-w-[1200px] items-center gap-8 lg:gap-16 ${i % 2 ? 'lg:grid-cols-[1fr_1.9fr]' : 'lg:grid-cols-[1.9fr_1fr]'}`}>
            <div className={`min-w-0 text-ink ${i % 2 ? 'lg:order-last' : ''}`}><Media w={w} url={mediaUrl} body={w.body} lazy /></div>
            <div className="min-w-0">
              <p className="text-white/75">{i + 1} of {s.rooms.length}</p>
              <h2 className="mt-1 text-[32px] leading-tight font-semibold break-words sm:text-[40px]"><Link to={`/w/${w.id}`} className="hover:underline">{w.title}</Link></h2>
              <p className="mt-1 text-lg text-marigold"><Names w={w} className="underline-offset-4 hover:underline" /></p>
              <p className="text-white/75">{w.discipline}{w.interprets && s.rooms.some((r) => r.work.id === w.interprets!.id) && `, answering “${w.interprets.title}”`}</p>
              {label && <p className="mt-5 border-l-2 border-marigold pl-4 text-lg leading-relaxed break-words">{label}</p>}
              <div className="mt-6 flex flex-wrap items-center gap-2"><ButtonLink to={`/w/${w.id}`} look="bare" className={LIGHT}><Eye size={18} />{w.answered || w.ownerId === me?.id ? 'Look closer' : 'Say what you saw'}</ButtonLink><LikeButton work={w} /></div>
              {w.ownerId === me?.id && <button type="button" className="mt-2 min-h-11 text-white/75 underline underline-offset-4" onClick={() => setOpen(w.id)}>Take my work out</button>}
            </div>
          </div>
        </section>))}
      <footer className="stage-light px-5 py-16 text-center sm:py-24">
        <h2 className="text-[32px] leading-tight font-semibold sm:text-[40px]">Made by</h2>
        <p className="mx-auto mt-4 max-w-2xl text-xl leading-relaxed">{people.map((p, i) => <span key={p.id}>{i > 0 && ', '}<Link to={`/u/${p.username}`} className="text-marigold underline-offset-4 hover:underline">{p.displayName}</Link></span>)}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">{s.theatre && <ButtonLink to={`/theatres/${s.theatre.id}`} className={GOLD}>Visit {s.theatre.name}</ButtonLink>}{s.state !== 'planned' && <Button look="bare" className={LIGHT} onClick={shareIt}><Share2 size={18} />Share this showcase</Button>}</div>
      </footer>
      {open === 'edit' && s.theatre && <ShowcaseForm theatreId={s.theatre.id} initial={s} onClose={close} onSaved={close} />}
      {open === 'delete' && <Confirm title="Delete this showcase?" action="Delete" onClose={close} onYes={async () => { navigate(s.theatre ? `/theatres/${s.theatre.id}` : '/', { replace: true }); await act(() => api.deleteShowcase(s.id), 'Deleted.'); }}>The works stay on KALA. The page and the words you wrote for it are gone for good. To end it and keep the page, set a last day instead.</Confirm>}
      {open && open !== 'edit' && open !== 'delete' && <Confirm title="Take your work out?" action="Take it out" onClose={close} onYes={async () => { const w = open; close(); await act(() => api.leaveShowcase(s.id, w), 'It’s no longer in this showcase.'); }}>It stays on KALA. Only a director can put it back in the showcase.</Confirm>}
    </article>
  );
}
