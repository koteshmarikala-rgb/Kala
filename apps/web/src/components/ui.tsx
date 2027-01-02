import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, type LinkProps } from 'react-router';
import type { UseQueryResult } from '@tanstack/react-query';
import { Info, X } from 'lucide-react';
import type { Profile } from '@kala/types';
import { messageOf } from '../lib/api';

const LOOK = {
  primary: 'bg-green text-white hover:bg-green-deep',
  quiet: 'border border-[#cfc9bd] bg-surface text-ink hover:border-ink',
  soft: 'bg-green-soft text-green-deep hover:bg-[#d5e2d9]',
  danger: 'bg-danger text-white hover:bg-[#8b2e1c]',
  bare: 'text-ink hover:bg-ink/5',
};
type Look = keyof typeof LOOK;
const base = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 font-medium whitespace-nowrap transition duration-200 enabled:active:scale-[0.985] [a]:active:scale-[0.985] disabled:opacity-50';

export const Button = ({ look = 'primary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look }) =>
  <button type="button" {...p} className={`${base} ${LOOK[look]} ${className}`} />;
export const ButtonLink = ({ look = 'primary', className = '', ...p }: LinkProps & { look?: Look; className?: string }) =>
  <Link {...p} className={`${base} ${LOOK[look]} ${className}`} />;
export const IconButton = ({ label, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) =>
  <button type="button" aria-label={label} title={label} {...p} className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-ink/5 disabled:opacity-30 ${className}`} />;

const TINTS = ['#315b4c', '#a4502f', '#2f5a78', '#7a4a6d', '#7d6120', '#8c3a3f'];
export function Avatar({ person, size = 40 }: { person: Profile; size?: number }) {
  const style = { width: size, height: size, fontSize: size * 0.42 };
  if (person.avatarUrl) return <img src={person.avatarUrl} alt="" style={style} className="shrink-0 rounded-full object-cover" />;
  const tint = TINTS[[...person.id].reduce((s, c) => s + c.charCodeAt(0), 0) % TINTS.length];
  return <span aria-hidden style={{ ...style, background: tint }} className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white">{[...new Intl.Segmenter().segment(person.displayName || '?')][0]!.segment}</span>;
}

export const Founding = () => <span className="rounded-full bg-marigold px-2.5 py-0.5 text-sm font-medium whitespace-nowrap">Founding member</span>;

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={`sheet max-h-[88dvh] w-full rounded-2xl bg-surface p-0 text-ink ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id={id} className="pt-1.5 text-2xl font-semibold">{title}</h2>
          <IconButton label="Close" onClick={onClose} className="-mt-1 -mr-2"><X size={22} /></IconButton>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Confirm({ title, children, action, onYes, onClose }: { title: string; children: ReactNode; action: string; onYes: () => void; onClose: () => void }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="text-muted">{children}</div>
      <div className="mt-6 flex justify-end gap-2"><Button look="bare" onClick={onClose}>Cancel</Button><Button look="danger" onClick={onYes}>{action}</Button></div>
    </Dialog>
  );
}

/** A small "i". What it explains opens only when somebody asks. Never put here who can see a work, a consent, or a warning. */
export function Tip({ about, children, className = '' }: { about: string; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false), close = () => setOpen(false);
  return <>
    <button type="button" aria-label="What is this?" aria-haspopup="dialog" onClick={() => setOpen(true)} className={`-my-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full align-middle opacity-65 hover:bg-current/10 hover:opacity-100 focus-visible:opacity-100 ${className}`}><Info size={19} aria-hidden /></button>
    {/* Outside the page's own forms and headings, so that nothing around it reacts. */}
    {open && createPortal(<Dialog title={about} onClose={close}><div className="text-lg text-muted">{children}</div><Button className="mt-6 w-full" onClick={close}>Got it</Button></Dialog>, document.body)}
  </>;
}

/** `hint` stays in sight, for what people must know. `tip` waits behind an "i". */
export function Field({ label, hint, tip, children }: { label: string; hint?: ReactNode; tip?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div><div className="mb-1.5 flex items-center"><label htmlFor={id} className="font-medium">{label}</label>{tip && <Tip about={label.replace(' (optional)', '')}>{tip}</Tip>}</div>{children(id)}{hint && <p className="mt-1.5 text-[15px] text-muted">{hint}</p>}</div>;
}
export const Check = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) => (
  <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-green" /><span>{children}</span></label>
);
export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={`min-h-11 rounded-full border px-4 transition duration-200 active:scale-[0.985] ${on ? 'border-green bg-green text-white' : 'border-[#cfc9bd] bg-surface hover:border-ink'}`}>{children}</button>
);

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="rounded-2xl bg-green-soft px-6 py-12 text-center"><p className="text-xl font-semibold">{title}</p>{children && <div className="mx-auto mt-2 max-w-md text-green-deep">{children}</div>}</div>
);

const Skeleton = () => (
  <div aria-busy="true" aria-label="Loading" className="columns-2 gap-5 lg:columns-3">
    {[220, 300, 180, 260, 210, 320].map((h, i) => <div key={i} style={{ height: h }} className="mb-5 animate-pulse rounded-md bg-line" />)}
  </div>
);

/** Loading, error and ready states for anything fetched. */
export function Load<T>({ q, children }: { q: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.isError) return <Empty title={messageOf(q.error)}><Button look="quiet" className="mt-3" onClick={() => q.refetch()}>Try again</Button></Empty>;
  return <Skeleton />;
}

export const Page = ({ children, narrow }: { children: ReactNode; narrow?: boolean }) =>
  <div className={`mx-auto w-full px-4 pt-6 pb-16 sm:px-6 md:pt-10 ${narrow ? 'max-w-2xl' : 'max-w-[1200px]'}`}>{children}</div>;
export const Title = ({ children, sub, tip }: { children: ReactNode; sub?: ReactNode; tip?: string }) =>
  <header className="mb-7"><div className="flex items-center gap-1"><h1 className="min-w-0 text-[34px] leading-[1.08] font-semibold break-words sm:text-[42px]">{children}</h1>{tip && <Tip about={typeof children === 'string' ? children : 'About this page'}>{tip}</Tip>}</div>{sub && <p className="mt-2 max-w-2xl text-lg text-muted">{sub}</p>}</header>;
