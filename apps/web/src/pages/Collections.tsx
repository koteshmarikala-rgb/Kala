import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowUp, GalleryHorizontal, GripVertical, Link2, Lock, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import type { CollectionDetail, WorkCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, useAct, useSession, useShare } from '../lib/api';
import { CollectionTile, Cover } from '../components/cards';
import { CollectionForm } from '../components/dialogs';
import { AddWorks, Names, ShowcaseForm } from '../components/together';
import { Avatar, Button, ButtonLink, Confirm, Dialog, Empty, IconButton, Load, Page, Title } from '../components/ui';

export function Collections() {
  const { data: me } = useSession(), { act } = useAct(), navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ['my-collections', me?.id], queryFn: () => api.myCollections() });
  return (
    <Page>
      <div className="flex flex-wrap items-start justify-between gap-x-6"><Title sub="Rank what you love. Your order is what KALA learns from.">Your collections</Title><Button className="mb-7" onClick={() => setCreating(true)}><Plus size={19} />New collection</Button></div>
      <Load q={q}>{(cs) => cs.length ? <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{cs.map((c) => <CollectionTile key={c.id} c={c} showOwner={false} />)}</div>
        : <Empty title="Make your first collection">Find a few works you love, then put them in order.<div className="mt-4"><ButtonLink to="/discover?tab=works">Browse artworks</ButtonLink></div></Empty>}</Load>
      {creating && <Dialog title="New collection" onClose={() => setCreating(false)}><CollectionForm submit="Create collection" onSubmit={async (f) => { const id = await act(() => api.createCollection(f)); if (id) { track('collection_create', { source: 'page' }); navigate(`/c/${id}`); } }} /></Dialog>}
    </Page>
  );
}

export function CollectionPage() {
  const { id = '' } = useParams(), { data: me } = useSession();
  const q = useQuery({ queryKey: ['collection', id, me?.id], queryFn: () => api.collection(id) });
  return <Page><Load q={q}>{(c) => <Detail key={c.id} c={c} mine={c.canManage} me={me?.id} admin={!!me?.isAdmin} visitor={!me} />}</Load></Page>;
}

function Detail({ c, mine, me, admin, visitor }: { c: CollectionDetail; mine: boolean; me?: string; admin: boolean; visitor: boolean }) {
  const { act } = useAct(), navigate = useNavigate(), share = useShare();
  const [order, setOrder] = useState(c.works), [open, setOpen] = useState<'edit' | 'delete' | 'add' | 'showcase' | null>(null);
  useEffect(() => setOrder(c.works), [c.works]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(TouchSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const move = async (from: number, to: number) => {
    if (from === to || to < 0) return;
    const next = arrayMove(order, from, to);
    setOrder(next); // Show the new order at once; go back if saving fails.
    if (!(await act(async () => { await api.reorderCollection(c.id, next.map((w) => w.id)); return true; }))) setOrder(order);
  };
  return (
    <>
      {visitor && <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-green p-6 text-white"><p className="text-lg">Collect works like these and meet the people who made them.</p><ButtonLink to="/signin" state={{ from: '/collections' }} className="!bg-marigold !text-ink">Join KALA</ButtonLink></div>}
      <header className="mb-8">
        <h1 className="text-[34px] leading-[1.08] font-semibold break-words sm:text-[46px]">{c.title}</h1>
        {c.description && <p className="mt-3 max-w-2xl text-lg text-muted">{c.description}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
          {c.theatre ? <span>Curated together at <Link to={`/theatres/${c.theatre.id}`} className="font-medium text-green underline underline-offset-4">{c.theatre.name}</Link></span> : <Link to={`/u/${c.owner.username}`} className="flex items-center gap-2.5 font-medium"><Avatar person={c.owner} size={36} />{c.owner.displayName}</Link>}
          <span className="flex items-center gap-1.5 text-muted">{!c.isPublic && <Lock size={16} />}{plural(c.count, 'work')}{!c.isPublic && (c.theatre ? ', members only' : ', private')}{c.featured && ', featured by KALA'}</span>
          <span className="flex flex-wrap items-center gap-1">
            {c.theatre && c.canAdd && <Button onClick={() => setOpen('add')}><Plus size={18} />Add a work</Button>}
            {c.theatre && mine && c.works.length > 0 && <Button look="soft" onClick={() => setOpen('showcase')}><GalleryHorizontal size={18} />Make a showcase</Button>}
            {c.isPublic && <Button look="quiet" onClick={() => share('collection', `/c/${c.id}`, c.title)}><Link2 size={18} />Share</Button>}
            {mine && <><IconButton label="Edit collection" onClick={() => setOpen('edit')}><Pencil size={20} /></IconButton><IconButton label="Delete collection" onClick={() => setOpen('delete')}><Trash2 size={20} /></IconButton></>}
            {admin && c.isPublic && <Button look="soft" onClick={() => act(() => api.setFeatured(c.id, !c.featured), c.featured ? 'No longer featured.' : 'Now featured.')}><Star size={18} />{c.featured ? 'Stop featuring' : 'Feature'}</Button>}
          </span>
        </div>
      </header>
      {!order.length && <Empty title="Nothing here yet">{c.theatre ? c.canAdd && 'Add the first work, and others will follow.' : mine && <ButtonLink to="/discover?tab=works" className="mt-3">Find works to add</ButtonLink>}</Empty>}
      {mine && order.length > 1 && <p className="mb-4 text-muted">Drag to rank. {c.theatre ? 'The first one leads.' : 'Your favourite goes first.'}</p>}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e: DragEndEvent) => { if (e.over) move(order.findIndex((w) => w.id === e.active.id), order.findIndex((w) => w.id === e.over!.id)); }}>
        <SortableContext items={order.map((w) => w.id)} strategy={verticalListSortingStrategy} disabled={!mine}>
          <ol className="space-y-3">{order.map((w, i) => <Row key={w.id} w={w} i={i} mine={mine} by={c.addedBy[w.id]} canRemove={mine || (!!me && c.addedBy[w.id]?.id === me)} up={() => move(i, i - 1)} remove={() => act(() => api.setInCollection(c.id, w.id, false), 'Removed.')} />)}</ol>
        </SortableContext>
      </DndContext>
      {open === 'add' && <AddWorks c={c} onClose={() => setOpen(null)} />}
      {open === 'showcase' && c.theatreId && <ShowcaseForm theatreId={c.theatreId} chosen={c.works} title={c.title} onClose={() => setOpen(null)} onSaved={(id) => navigate(`/showcases/${id}`)} />}
      {open === 'edit' && <Dialog title="Edit collection" onClose={() => setOpen(null)}><CollectionForm initial={c} submit="Save changes" onSubmit={async (f) => { if (await act(async () => { await api.updateCollection(c.id, f); return true; }, 'Saved.')) setOpen(null); }} /></Dialog>}
      {open === 'delete' && <Confirm title="Delete this collection?" action="Delete" onClose={() => setOpen(null)} onYes={async () => { navigate('/collections', { replace: true }); await act(() => api.deleteCollection(c.id), 'Deleted.'); }}>The works in it stay on KALA. Only {c.theatre ? 'the' : 'your'} list is removed.</Confirm>}
    </>
  );
}

function Row({ w, i, mine, by, canRemove, up, remove }: { w: WorkCard; i: number; mine: boolean; by?: { name: string }; canRemove: boolean; up: () => void; remove: () => void }) {
  const s = useSortable({ id: w.id, disabled: !mine });
  return (
    <li ref={s.setNodeRef} style={{ transform: CSS.Transform.toString(s.transform), transition: s.transition }} className={`flex items-center gap-3 rounded-2xl bg-surface p-3 sm:gap-5 sm:p-4 ${s.isDragging ? 'relative z-10 shadow-2xl' : 'border border-line'}`}>
      <span className={`w-8 shrink-0 text-center font-semibold tabular-nums sm:w-14 ${i === 0 ? 'text-4xl text-terracotta sm:text-6xl' : 'text-2xl sm:text-4xl'}`}>{i + 1}</span>
      <Link to={`/w/${w.id}`} className={`block shrink-0 overflow-hidden rounded-[4px] ${i === 0 ? 'size-28 sm:size-56' : 'size-20 sm:size-32'} [&>*]:h-full [&>*]:object-cover`}><Cover work={w} mini /></Link>
      <div className="min-w-0 flex-1"><h2 className={`line-clamp-2 font-semibold ${i === 0 ? 'text-xl sm:text-3xl' : 'text-lg sm:text-xl'}`}><Link to={`/w/${w.id}`}>{w.title}</Link></h2><p className="text-muted"><Names w={w} /></p>{by && <p className="text-[15px] text-green">Added by {by.name}</p>}
        {canRemove && <div className="-ml-3 flex">{mine && <IconButton label={`Move ${w.title} up`} disabled={i === 0} onClick={up}><ArrowUp size={19} /></IconButton>}<IconButton label={`Remove ${w.title}`} onClick={remove}><X size={19} /></IconButton></div>}
      </div>
      {mine && <button type="button" {...s.attributes} {...s.listeners} aria-label={`Drag ${w.title} to a new rank`} className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-muted"><GripVertical /></button>}
    </li>
  );
}
