import { USAGE_WORDING } from '@kala/business-logic';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { DISCIPLINES, INTERESTS, NOTIFICATION_KINDS, STAGE_ROLES, type NotificationKind, type Profile, type StageRole } from '@kala/types';
import { api, useAct, useSession } from '../lib/api';
import { useSignOut } from '../components/AccountMenu';
import { restartGuide } from '../components/Guide';
import { prepareAvatar } from '../lib/media';
import { Avatar, Button, Check, Chip, Confirm, Dialog, Field, Page, Title } from '../components/ui';

const flip = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
const H = ({ children }: { children: string }) => <h2 className="mt-14 mb-4 text-2xl font-semibold">{children}</h2>;

export function Settings() {
  const { data: me } = useSession();
  return me ? <Form key={me.id} me={me} /> : null;
}

function Form({ me }: { me: Profile }) {
  const { act, say } = useAct(), navigate = useNavigate(), signOut = useSignOut();
  const [f, setF] = useState({ displayName: me.displayName, bio: me.bio, city: me.city, showCity: me.showCity, link: me.link, disciplines: me.disciplines, interests: me.interests, stageRoles: me.stageRoles, showTheatres: me.showTheatres });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const [copy, setCopy] = useState(''), [deleting, setDeleting] = useState(false);
  const { data: blocked } = useQuery({ queryKey: ['blocked', me.id], queryFn: () => api.blocked() });
  return (
    <Page narrow>
      <Title>Settings</Title>
      <div className="mb-6 flex items-center gap-4">
        <Avatar person={me} size={84} />
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-[#cfc9bd] bg-surface px-5 font-medium focus-within:outline-2 focus-within:outline-green hover:border-ink">Change photo<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) act(async () => api.setAvatar(await prepareAvatar(file)), 'Photo updated.'); e.target.value = ''; }} /></label>
        {me.avatarUrl && <Button look="bare" onClick={() => act(() => api.setAvatar(null), 'Photo removed.')}>Remove</Button>}
      </div>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); act(() => api.updateProfile(f), 'Profile saved.'); }}>
        <Field label="Name">{(id) => <input id={id} className="field" maxLength={60} value={f.displayName} onChange={(e) => set({ displayName: e.target.value })} />}</Field>
        <Field label="One line about you">{(id) => <textarea id={id} className="field" rows={2} maxLength={300} value={f.bio} onChange={(e) => set({ bio: e.target.value })} />}</Field>
        <Field label="Website or social link">{(id) => <input id={id} className="field" inputMode="url" placeholder="https://" value={f.link} onChange={(e) => set({ link: e.target.value })} />}</Field>
        <Field label="City">{(id) => <input id={id} className="field" maxLength={60} value={f.city} onChange={(e) => set({ city: e.target.value })} />}</Field>
        <Check checked={f.showCity} onChange={(showCity) => set({ showCity })}>Show my city on my profile and use it to suggest people nearby</Check>
        <Check checked={f.showTheatres} onChange={(showTheatres) => set({ showTheatres })}>Show my theatres and clubs on my profile. Members-only ones are shown only to their members.</Check>
        <fieldset><legend className="font-medium">I’m here as</legend><p className="mb-2 text-[15px] text-muted">Choose one or both. If you run a theatre and show your theatres, Director is added by itself.</p><div className="flex flex-wrap gap-2">{(Object.keys(STAGE_ROLES) as StageRole[]).map((r) => <Chip key={r} on={f.stageRoles.includes(r)} onClick={() => set({ stageRoles: flip(f.stageRoles, r) })}>{STAGE_ROLES[r]}</Chip>)}</div></fieldset>
        <fieldset><legend className="mb-2 font-medium">Art forms</legend><div className="flex flex-wrap gap-2">{DISCIPLINES.map((d) => <Chip key={d} on={f.disciplines.includes(d)} onClick={() => set({ disciplines: flip(f.disciplines, d) })}>{d}</Chip>)}</div></fieldset>
        <fieldset><legend className="mb-2 font-medium">What I love</legend><div className="flex flex-wrap gap-2">{INTERESTS.map((d) => <Chip key={d} on={f.interests.includes(d)} onClick={() => set({ interests: flip(f.interests, d) })}>{d}</Chip>)}</div></fieldset>
        <Button type="submit">Save profile</Button>
      </form>
      <H>Tell me about</H>
      {(Object.keys(NOTIFICATION_KINDS) as NotificationKind[]).filter((k) => k !== 'content_hidden').map((k) => <Check key={k} checked={!me.mutedNotifications.includes(k)} onChange={(on) => act(() => api.setNotificationMuted(k, !on))}>{NOTIFICATION_KINDS[k]}</Check>)}
      <H>Blocked people</H>
      {blocked?.length ? <ul className="space-y-2">{blocked.map((p) => <li key={p.id} className="flex items-center gap-3"><Avatar person={p} /><span className="flex-1 font-medium">{p.displayName}</span><Button look="quiet" onClick={() => act(() => api.setBlocked(p.id, false), `${p.displayName} is unblocked.`)}>Unblock</Button></li>)}</ul> : <p className="text-muted">You haven’t blocked anyone.</p>}
      <H>Decisions</H>
      <p className="text-muted">When KALA hides something of yours, the reason is here, and you can ask for another look. <Link to="/decisions" className="inline-flex min-h-11 items-center font-medium text-green underline">See decisions about my work</Link></p>
      <H>Your choices about data</H>
      <Check checked={!!me.countUse} onChange={(on) => act(() => api.setChoice('usage', on, USAGE_WORDING), on ? 'Saved. Thank you.' : 'Saved. KALA has stopped counting.')}>{USAGE_WORDING}</Check>
      <H>First steps</H>
      <p className="text-muted">Want the guide from your first day again?</p>
      <Button look="quiet" className="mt-2" onClick={() => { restartGuide(me.id); navigate('/'); }}>Show me the first steps</Button>
      <H>Your data and account</H>
      <div className="flex flex-wrap gap-2">
        <Button look="quiet" onClick={async () => { const t = await act(() => api.exportData()); if (t) setCopy(t); }}>Get a copy of my data</Button>
        <Button look="quiet" onClick={signOut}>Sign out</Button>
        <Button look="bare" className="!text-danger" onClick={() => setDeleting(true)}>Delete my account</Button>
      </div>
      {copy && <Dialog wide title="Your data" onClose={() => setCopy('')}><textarea readOnly aria-label="Your data" className="field font-mono !text-sm" rows={14} value={copy} /><Button className="mt-4" onClick={() => navigator.clipboard.writeText(copy).then(() => say('Copied.'), () => say('Select the text and copy it.'))}>Copy all</Button></Dialog>}
      {deleting && <Confirm title="Delete your account?" action="Delete everything" onClose={() => setDeleting(false)} onYes={async () => { navigate('/', { replace: true }); await act(() => api.deleteAccount(), 'Your account and everything in it is gone.'); }}>Your works, collections, comments and connections will be removed, including from other people’s collections. This can’t be undone.</Confirm>}
    </Page>
  );
}
