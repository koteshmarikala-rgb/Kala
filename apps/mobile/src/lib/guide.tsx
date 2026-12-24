import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, demo, useAct, useSession } from './app';
import { navigator, type Screens } from './nav';
import { as, sleep, world } from './preview';
import { C } from '../theme';
import { Go, T } from '../components/text';
import { Avatar, Button, Sheet } from '../components/ui';

/** The preview's walk-through: two people, one theatre, from the first opening to a second visit. The real app has none of this. */
type Walk = 'artist' | 'viewer';
interface Trip { walk: Walk; /** Works opened, and those opened again after a night. */ opened: string[]; slept: boolean; later: string[]; answered: boolean; /** Answers the artist had sent by the first night. */ told: number }
const fresh = (walk: Walk): Trip => ({ walk, opened: [], slept: false, later: [], answered: false, told: 0 });
const CREDITS = (globalThis as { KALA_CREDITS?: [words: string, url: string][] }).KALA_CREDITS ?? [];
const SAW: [by: string, feeling: 'moved' | 'create' | 'calm', text: string][] = [['kavya', 'moved', 'Two people who trust the floor less than they trust each other.'], ['arjun', 'calm', 'The quiet right after the music stops.'], ['sara', 'create', 'It feels like a secret said loudly. I want to draw it.']];

/** The step the walk is on. Null once it's finished. */
function step(t: Trip): { n: number; text: string; night?: boolean } | null {
  const d = world.d!, me = d.me, mine = d.works.find((w) => w.ownerId === me);
  if (!d.profiles.find((p) => p.id === me)?.onboarded) return { n: 1, text: t.walk === 'artist' ? 'Join, choose “Show something I made”, and find a theatre' : 'Join, choose “Enjoy what others make”, and find a theatre' };
  if (!mine && !t.opened.length && !d.members.some((m) => m.a === me)) return { n: 1, text: 'Find a theatre to belong to' };
  if (t.walk === 'artist') {
    if (!mine) return { n: 2, text: 'Share your first piece. Only the piece itself is needed' };
    if (!t.answered) return { n: 2, text: 'There it is, on the canvas. Someone is looking at it…' };
    if (!t.opened.includes(mine.id)) return { n: 3, text: 'Three people responded. Tap to read them' };
    const told = d.comments.filter((c) => c.authorId === me && c.parentId);
    if (!told.length) return { n: 4, text: 'Answer one of them. One tap is enough' };
    if (!t.slept) return { n: 4, text: 'They’re told. That’s today done', night: true };
    if (!t.later.includes(mine.id)) return { n: 5, text: 'They wrote back, and someone new came. Tap to see' };
    return told.length > t.told ? null : { n: 5, text: 'Answer again, and it’s a conversation' };
  }
  const said = d.comments.find((c) => c.authorId === me && c.isView), felt = d.likes.find((l) => l.a === me)?.b;
  if (!t.opened.length) return { n: 2, text: 'Tap a piece that catches your eye' };
  if (!felt) return { n: 3, text: 'Tap how it makes you feel' };
  if (!said) return t.slept ? null : { n: 3, text: 'Say what you saw, or skip and read what it means', night: true };
  if (!t.slept) return { n: 4, text: 'The artist is told. That’s today done', night: true };
  if (!t.later.includes(said.workId)) return { n: 5, text: 'The artist answered you. Tap to read it' };
  return d.comments.some((c) => c.authorId === me && c.parentId === said.id) ? null : { n: 5, text: 'Write back, right under their words' };
}

export function Guide() {
  const { act, say } = useAct(), { data: me } = useSession(), [trip, setTrip] = useState<Trip | null>(null), [open, setOpen] = useState(false), [credits, setCredits] = useState(false), [, tick] = useState(0), waiting = useRef('');
  const { data: people } = useQuery({ queryKey: ['people'], queryFn: () => demo!.people() });
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 700); return () => clearInterval(t); }, []);
  const route = navigator.isReady() ? navigator.getCurrentRoute() : undefined, seen = route?.name === 'Work' ? (route.params as Screens['Work']).id : '', d = world.d, mine = trip?.walk === 'artist' ? d?.works.find((w) => w.ownerId === d.me)?.id ?? '' : '';
  useEffect(() => { if (seen) setTrip((t) => t && !(t.slept ? t.later : t.opened).includes(seen) ? { ...t, [t.slept ? 'later' : 'opened']: [...(t.slept ? t.later : t.opened), seen] } : t); }, [seen]);
  // A few seconds after a first piece goes up, three sample people respond to it.
  useEffect(() => {
    if (!mine || waiting.current === mine) return;
    waiting.current = mine;
    setTimeout(async () => {
      await act(async () => { for (const [by, feeling, text] of SAW) { await as(by).setFeeling(mine, feeling); await as(by).shareView(mine, text); } });
      setTrip((t) => t && { ...t, opened: [], answered: true });
    }, 6000);
  }, [mine, act]);
  const start = async (walk: Walk) => { setOpen(false); await act(() => api.signOut()); setTrip(fresh(walk)); if (navigator.isReady()) navigator.navigate('Start', undefined, { pop: true }); };
  const tomorrow = async () => {
    const id = d!.me!, name = d!.profiles.find((p) => p.id === id)!.displayName.split(' ')[0];
    await act(async () => {
      sleep();
      const asked = d!.connections.filter((c) => c.from === id && c.status === 'pending');
      for (const c of asked) { const them = as(c.to, 9); await them.respondConnection(c.id, true); await them.sendMessage(c.to === id ? c.from : id, trip!.walk === 'artist' ? `Hi ${name}! I opened your piece twice last night. Shall we make something together?` : `Hi ${name}! What you saw in my work stayed with me. Thank you for saying it.`); }
      const view = d!.comments.find((c) => c.authorId === id && c.isView), work = view && d!.works.find((w) => w.id === view.workId);
      if (view && work) await as(work.ownerId, 8).addComment(work.id, 'I hadn’t seen it that way, and now I can’t stop. Thank you.', view.id);
      if (trip!.walk === 'artist' && mine) { const told = d!.comments.find((c) => c.authorId === id && c.parentId), first = told && d!.comments.find((c) => c.id === told.parentId); if (first) await as(first.authorId, 8).addComment(mine, 'I went back to look at it again this morning. How long had you been waiting for that moment?', first.id); const them = as('imran', 7); await them.shareView(mine, 'Two brush strokes that found each other in the dark.'); await them.setFeeling(mine, 'moved'); }
      await api.recordVisit();
    });
    setTrip((t) => t && { ...t, slept: true, told: d!.comments.filter((c) => c.authorId === id && c.parentId).length });
    navigator.navigate('Start', { fresh: `day${Date.now()}` }, { pop: true });
    say('Good morning. It’s the next day.');
  };
  const now = trip && d ? step(trip) : null, bar = { backgroundColor: '#fff', paddingLeft: 14, paddingRight: 8, minHeight: 46, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 10 } as const;
  return (
    <>
      <View style={bar}>
        {trip ? <><View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center' }}><T size={14} w={700} color="#fff" maxFontSizeMultiplier={1}>{now ? now.n : '✓'}</T></View><T size={14} w={600} color={C.night} numberOfLines={2} maxFontSizeMultiplier={1} style={{ flex: 1, lineHeight: 18 }}>{now ? now.text : trip.walk === 'artist' ? 'That’s the artist’s journey. Now be a viewer' : 'That’s the viewer’s journey'}</T></>
          : <T size={14} w={600} color={C.night} numberOfLines={1} maxFontSizeMultiplier={1} style={{ flex: 1 }}>{me?.displayName ? `Preview. You are ${me.displayName}` : 'Preview with sample people'}</T>}
        {now?.night ? <Small label="Next day" onPress={tomorrow} /> : trip && !now && trip.walk === 'artist' ? <Small label="Start" onPress={() => start('viewer')} /> : null}
        <Small quiet label="Menu" onPress={() => setOpen(true)} />
      </View>
      {open && <Sheet title="Walk through KALA" onClose={() => setOpen(false)}>
        <T color={C.muted}>Each walk takes about two minutes, from the first opening to a second visit. The white bar shows what to do next.</T>
        <Button big wide label="As someone with a piece to show" onPress={() => start('artist')} /><Button big wide look="white" label="As someone who loves to look" onPress={() => start('viewer')} />
        <T head size={22} style={{ marginTop: 10 }}>Or be a sample person</T>
        <View>{people?.map((p) => <Pressable key={p.id} accessibilityRole="button" onPress={() => { setOpen(false); setTrip(null); act(() => demo!.actAs(p.id), `You are now ${p.displayName}.`); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}><Avatar person={p} /><View style={{ flex: 1 }}><T w={600}>{p.displayName}</T><T color={C.muted} numberOfLines={1}>{p.isAdmin ? 'Moderator' : p.disciplines.join(', ')}</T></View></Pressable>)}</View>
        <T size={14} color={C.muted}>The people, works and map are samples, and nothing you do here is sent or saved. The photos and clips are other people’s work, shared under CC BY 2.0 and cropped. <Go size={14} onPress={() => setCredits(!credits)}>Photo credits</Go></T>
        {credits && CREDITS.map(([words, url]) => <T key={url} size={14} color={C.muted}>{words} <Go size={14} onPress={() => { Linking.openURL(url).catch(() => {}); }}>Source</Go></T>)}
      </Sheet>}
    </>
  );
}
const Small = ({ label, quiet, onPress }: { label: string; quiet?: boolean; onPress: () => void }) => <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 36, justifyContent: 'center', borderRadius: 18, paddingHorizontal: 14, backgroundColor: quiet ? 'transparent' : C.main }}><T size={14} w={700} color={C.night} maxFontSizeMultiplier={1} style={quiet && { textDecorationLine: 'underline' }}>{label}</T></Pressable>;
