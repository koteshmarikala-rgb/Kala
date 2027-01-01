import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { LogOut, Settings as Cog, UserRound, UsersRound } from 'lucide-react';
import type { Profile } from '@kala/types';
import { api, useAct } from '../lib/api';
import { Avatar } from './ui';

/** Leaves the account on this device and shows the visitors' homepage. */
export function useSignOut() {
  const { act } = useAct(), navigate = useNavigate();
  // At once, or the members' page would notice first and ask them to sign in. Again at the end, for someone who was still joining.
  return async () => { await navigate('/', { flushSync: true }); await act(() => api.signOut(), 'You’re signed out.'); navigate('/', { replace: true }); };
}

/** The member's picture, at the top of every page. Everything about their own account is behind it. */
export function AccountMenu({ me }: { me: Profile }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), signOut = useSignOut(), { key } = useLocation();
  useEffect(() => setOpen(false), [key]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('pointerdown', away); document.addEventListener('focusin', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('focusin', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const row = 'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-ink/5';
  return (
    <div ref={box} className="relative ml-1 shrink-0">
      <button ref={button} type="button" aria-label="Your account" aria-expanded={open} onClick={() => setOpen(!open)} className={`flex size-11 items-center justify-center rounded-full ${open ? 'bg-green-soft' : 'hover:bg-ink/5'}`}><Avatar person={me} size={36} /></button>
      {open && <div className="absolute top-full right-0 z-10 mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-xl">
        <p className="truncate px-3 pt-2 font-semibold">{me.displayName}</p><p className="truncate px-3 pb-2 text-[15px] text-muted">@{me.username}</p>
        <ul className="border-t border-line pt-2">
          <li><Link to={`/u/${me.username}`} onClick={() => setOpen(false)} className={row}><UserRound size={20} aria-hidden />Your profile</Link></li>
          <li><Link to="/connections" onClick={() => setOpen(false)} className={row}><UsersRound size={20} aria-hidden />Connections</Link></li>
          <li><Link to="/settings" onClick={() => setOpen(false)} className={row}><Cog size={20} aria-hidden />Settings</Link></li>
          <li className="mt-2 border-t border-line pt-2"><button type="button" onClick={() => { setOpen(false); signOut(); }} className={row}><LogOut size={20} aria-hidden />Sign out</button></li>
        </ul>
      </div>}
    </div>
  );
}
