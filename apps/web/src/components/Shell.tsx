import { useState, type CSSProperties } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Bell, Compass, House, Layers, MessageCircle, Play, Plus, ShieldCheck, Theater, UsersRound } from 'lucide-react';
import type { DemoApi } from '@kala/api-client';
import { api, demo, plural, useAct, useSession, useVisits } from '../lib/api';
import { AccountMenu, useSignOut } from './AccountMenu';
import { GuideNext } from './Guide';
import { Logo } from './Logo';
import { Avatar, Button, ButtonLink, Dialog } from './ui';

const Badge = ({ n, className = '' }: { n?: number; className?: string }) => (n ? <span className={`absolute top-0.5 right-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[13px] font-semibold text-white ${className}`}>{n > 9 ? '9+' : n}</span> : null);

function DemoBar({ demo }: { demo: DemoApi }) {
  const { data: me } = useSession(), { act } = useAct(), navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { data: people } = useQuery({ queryKey: ['people'], queryFn: () => demo.people() });
  const go = async (work: () => Promise<void>, to: string, done: string) => { setOpen(false); await act(work, done); navigate(to); };
  return (
    <div className="bg-ink text-canvas">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 text-[15px] sm:px-6">
        <p className="min-w-0 truncate">Demo with sample people{me?.displayName ? `. You are ${me.displayName}` : ''}</p>
        <button type="button" onClick={() => setOpen(true)} className="min-h-11 shrink-0 font-medium underline underline-offset-4">Switch person</button>
      </div>
      {open && (
        <Dialog title="Be someone else" onClose={() => setOpen(false)}>
          <p className="mb-3 text-muted">Try both sides: send a request as one person, then answer it as another. Everything stays in this browser.</p>
          <ul className="-mx-2">{people?.map((p) => <li key={p.id}><button type="button" onClick={() => go(() => demo.actAs(p.id), p.isAdmin ? '/admin' : '/', `You are now ${p.displayName}.`)} className={`flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-canvas ${p.id === me?.id ? 'bg-green-soft' : ''}`}><Avatar person={p} /><span className="min-w-0"><span className="block font-semibold">{p.displayName}</span><span className="block truncate text-muted">{p.isAdmin ? 'Moderator: reports and featuring' : p.disciplines.join(', ')}</span></span></button></li>)}</ul>
          <div className="mt-4 flex flex-wrap gap-2"><Button look="quiet" onClick={() => go(() => api.signOut(), '/', 'You’re signed out.')}>Be a new visitor</Button><Button look="bare" onClick={() => go(() => demo.reset(), '/', 'The demo is back to the start.')}>Reset the demo</Button></div>
        </Dialog>
      )}
    </div>
  );
}

const TABS = [['/', 'Home', House], ['/discover', 'Discover', Compass], ['/upload', 'Create', Plus], ['/theatres', 'Theatres', Theater], ['/collections', 'Collections', Layers]] as const;

export function Shell({ embedded }: { embedded?: boolean }) {
  const { data: me } = useSession();
  const { data: badges } = useQuery({ queryKey: ['badges'], queryFn: () => api.badges(), refetchInterval: me?.onboarded ? 30_000 : false });
  const here = useLocation(), { pathname } = here;
  const writing = pathname.startsWith('/messages'); // Messages fill the screen, so there's no footer.
  const messages = badges?.messages ?? 0, requests = badges?.requests ?? 0;
  const member = !!me?.onboarded, signOut = useSignOut();
  useVisits(member ? me.id : undefined);
  return (
    <div style={{ '--demo-bar': demo ? '44px' : '0px' } as CSSProperties} className={`min-h-dvh ${!member ? '' : writing ? 'pb-16 md:pb-0' : 'pb-20 md:pb-0'}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-surface focus:p-3">Skip to content</a>
      {demo && <DemoBar demo={demo} />}
      <header className="sticky top-0 z-30 border-b border-ink/9 bg-canvas/92 shadow-[0_4px_18px_rgb(32_32_31/0.035)] backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-2 px-4 sm:px-6">
          <Link to="/" aria-label="KALA home" className={`mr-auto flex min-h-11 shrink-0 items-center ${member ? 'md:mr-2 lg:mr-6' : ''}`}><Logo square className={`size-10 rounded-[9px] ${me?.isAdmin ? 'lg:hidden' : member ? 'min-[360px]:max-md:hidden lg:hidden' : 'hidden'}`} /><Logo className={`h-8 w-32 rounded-[7px] ${me?.isAdmin ? 'max-lg:hidden' : member ? 'max-[359px]:hidden md:max-lg:hidden' : ''}`} /></Link>
          {member ? (
            <>
              <nav aria-label="Main" className="mr-auto hidden items-center gap-1 md:flex">
                {TABS.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex min-h-11 items-center rounded-full px-3 lg:px-4 font-medium transition duration-200 hover:-translate-y-px ${isActive ? 'bg-green-soft text-green-deep' : 'hover:bg-ink/5'}`}>{label}</NavLink>)}
                <NavLink to="/watch" className={({ isActive }) => `hidden min-h-11 items-center rounded-full px-4 font-medium transition duration-200 hover:-translate-y-px lg:flex ${isActive ? 'bg-green-soft text-green-deep' : 'hover:bg-ink/5'}`}>Watch</NavLink>
                <NavLink to="/challenges" className={({ isActive }) => `hidden min-h-11 items-center rounded-full px-4 font-medium transition duration-200 hover:-translate-y-px xl:flex ${isActive ? 'bg-green-soft text-green-deep' : 'hover:bg-ink/5'}`}>Challenges</NavLink>
              </nav>
              <NavLink to="/watch" aria-label="Watch" title="Watch" className="flex size-11 items-center justify-center rounded-full hover:bg-ink/5 lg:hidden"><Play size={22} /></NavLink>
              {me.isAdmin && <NavLink to="/admin" aria-label={`Moderation, ${badges?.reports ?? 0} open reports`} title="Moderation" className="relative flex size-11 items-center justify-center rounded-full hover:bg-ink/5"><ShieldCheck size={22} /><Badge n={badges?.reports} /></NavLink>}
              {/* On smaller screens, connection requests are counted here and shown at the top of the inbox. */}
              <NavLink to="/messages" aria-label={`Messages, ${plural(messages, 'conversation')} with something new`} title="Messages" className="relative flex size-11 items-center justify-center rounded-full hover:bg-ink/5"><MessageCircle size={22} /><Badge n={messages} className="max-lg:hidden" /><Badge n={messages + requests} className="lg:hidden" /></NavLink>
              <NavLink to="/connections" aria-label={`Connections, ${requests} requests`} title="Connections" className="relative hidden lg:flex size-11 items-center justify-center rounded-full hover:bg-ink/5"><UsersRound size={22} /><Badge n={requests} /></NavLink>
              <NavLink to="/notifications" aria-label={`Notifications, ${badges?.notifications ?? 0} new`} title="Notifications" className="relative flex size-11 items-center justify-center rounded-full hover:bg-ink/5"><Bell size={22} /><Badge n={badges?.notifications} /></NavLink>
              <AccountMenu me={me} />
            </>
          ) : me ? <>{pathname !== '/welcome' && <Link to="/welcome" className="flex min-h-11 items-center px-2 font-medium text-green underline">Finish joining</Link>}<Button look="bare" onClick={signOut}>Sign out</Button></> : <><Link to="/watch" className="hidden min-h-11 items-center px-4 font-medium sm:flex">Watch</Link><Link to="/theatres" className="hidden min-h-11 items-center px-4 font-medium sm:flex">Theatres</Link><ButtonLink to="/signin" state={pathname === '/signin' ? here.state : { from: pathname }}>Join or sign in</ButtonLink></>}
        </div>
        {member && <GuideNext />}
      </header>
      <main id="main"><Outlet /></main>
      {!writing && <footer className="border-t border-line px-4 py-8 text-center text-[15px] text-muted">
        <Logo className="mx-auto mb-4 h-7 w-28 rounded-md" />
        <nav aria-label="Legal" className="flex flex-wrap justify-center gap-x-5">{[['guidelines', 'Community Guidelines'], ['terms', 'Terms'], ['privacy', 'Privacy'], ['ai', 'AI and your work'], ['grievance', 'Raise a concern']].map(([p, l]) => <Link key={p} to={`/legal/${p}`} className="flex min-h-11 items-center hover:text-ink">{l}</Link>)}</nav>
      </footer>}
      {member && (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgb(32_32_31/0.07)] md:hidden">
          {TABS.map(([to, label, Icon]) => (
            <NavLink key={label} to={to} end={to === '/'} className={({ isActive }) => `flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[13px] tracking-tight ${isActive ? 'font-semibold text-green' : 'text-muted'}`}>
              {label === 'Create' ? <span className="flex h-7 w-11 items-center justify-center rounded-full bg-green text-white"><Icon size={20} /></span> : <Icon size={23} />}{label}
            </NavLink>
          ))}
        </nav>
      )}
      {!embedded && <ScrollRestoration />}
    </div>
  );
}
