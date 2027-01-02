import { Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AudioLines, Heart, Play, Plus, Trophy } from 'lucide-react-native';
import type { ChallengeCard, WorkCard } from '@kala/types';
import { credit } from '@kala/business-logic';
import { timing } from '../lib/app';
import { C, HUES, TILES, type Hue } from '../theme';
import { Block, Drift, Shape } from './blocks';
import { Heading, T } from './text';
import { Pool, Scrim } from './light';
import { Button, Picture } from './ui';

const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
const COLUMNS = 6;

export type Piece = { id: string; kind: 'work'; work: WorkCard } | { id: string; kind: 'add' } | { id: string; kind: 'challenge'; challenge: ChallengeCard };
interface Spot { piece: Piece | null; x: number; y: number; w: number; h: number }

/** The sizes that suit a piece, best first, in cells across and down. */
function sizes(p: Piece, first: boolean): [number, number][] {
  if (p.kind === 'add') return first ? [[3, 2]] : [[2, 2], [3, 2]];
  if (p.kind === 'challenge') return [[3, 2], [2, 2], [4, 2]];
  const { mediaKind, thumbUrl, width, height, id } = p.work, pick = hash(id) % 3, r = thumbUrl && height ? width / height : 1;
  if (mediaKind === 'text') return [[3, 2], [2, 3], [4, 2]];
  if (!thumbUrl) return [[2, 1], [3, 1], [4, 1]];
  if (first) return r < 0.85 ? [[3, 4]] : [[4, 3]];
  if (r > 1.2) return pick === 0 ? [[4, 3], [3, 2], [2, 2]] : [[3, 2], [2, 2], [4, 3]];
  if (r < 0.85) return pick === 0 ? [[3, 4], [2, 3]] : [[2, 3], [3, 4]];
  return pick === 0 ? [[3, 3], [2, 2]] : [[2, 2], [3, 3]];
}

/** Lays pieces side by side like a quilt, with no gaps between them. The same pieces always make the same quilt. */
export function lay(pieces: Piece[]): { spots: Spot[]; rows: number } {
  const taken = new Set<number>(), spots: Spot[] = [], at = (x: number, y: number) => y * COLUMNS + x;
  let rows = 0, x = 0, y = 0;
  const next = () => { while (taken.has(at(x, y))) { x++; if (x === COLUMNS) { x = 0; y++; } } let run = 1; while (x + run < COLUMNS && !taken.has(at(x + run, y))) run++; return run; };
  const put = (piece: Piece | null, w: number, h: number) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) taken.add(at(x + i, y + j)); spots.push({ piece, x, y, w, h }); rows = Math.max(rows, y + h); };
  pieces.forEach((p, i) => {
    const run = next(), all = sizes(p, !i), fits = all.find(([w]) => w <= run && run - w !== 1);
    if (fits) return put(p, ...fits);
    const w = run > 4 ? run - 2 : run, flat = p.kind === 'work' && !p.work.thumbUrl && p.work.mediaKind !== 'text';
    put(p, w, flat ? 1 : p.kind === 'work' && p.work.thumbUrl ? Math.min(4, Math.max(2, Math.round(w / (p.work.width / (p.work.height || 1) || 1)))) : 2);
  });
  // Plain colours fill what's left of the last rows.
  while (pieces.length && taken.size < rows * COLUMNS) { const run = next(); let h = 1; while (y + h < rows && !taken.has(at(x, y + h))) h++; put(null, run, h); }
  return { spots, rows };
}

/** The heights of the bars are the piece's own, not its real sound. */
const Bars = ({ id, tall }: { id: string; tall: number }) => <View style={{ flex: 1, height: tall, flexDirection: 'row', alignItems: 'center', gap: 3, overflow: 'hidden' }}>{Array.from({ length: 22 }, (_, i) => <View key={i} style={{ width: 3.5, borderRadius: 2, height: tall * (0.2 + (hash(`${id}${i}`) % 80) / 100), backgroundColor: '#fff' }} />)}</View>;

/** Everyone's pieces as one artwork. `small` leaves out words, for quilts seen from afar. */
export function Quilt({ pieces, wide, gap = 4, small, max, fresh, onOpen }: { /** A piece that has just joined. */ fresh?: string; pieces: Piece[]; wide: number; gap?: number; small?: boolean; /** The most height it may take. */ max?: number; onOpen?: (p: Piece) => void }) {
  const cell = (wide - gap * (COLUMNS - 1)) / COLUMNS, { spots, rows } = lay(pieces), tall = rows * (cell + gap) - gap;
  return (
    <View style={{ width: wide, height: Math.max(0, max ? Math.min(max, tall) : tall), overflow: 'hidden' }}>
      {spots.map((s, i) => {
        const box = { position: 'absolute', left: s.x * (cell + gap), top: s.y * (cell + gap), width: s.w * (cell + gap) - gap, height: s.h * (cell + gap) - gap, borderRadius: small ? 2 : 5, overflow: 'hidden' } as const;
        if (!s.piece) return <View key={`fill${i}`} style={[box, { backgroundColor: TILES[i % TILES.length]![0], opacity: 0.35 }]} />;
        const inside = <><Inside piece={s.piece} small={small} tall={box.height} />{s.piece.id === fresh && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 5, borderColor: C.main, borderRadius: 5 }]} />}</>;
        return onOpen ? <Pressable key={s.piece.id} accessibilityRole="button" accessibilityLabel={said(s.piece)} onPress={() => onOpen(s.piece!)} style={({ pressed }) => [box, { opacity: pressed ? 0.7 : 1 }]}>{inside}</Pressable> : <View key={s.piece.id} style={box}>{inside}</View>;
      })}
    </View>
  );
}
const said = (p: Piece) => p.kind === 'add' ? 'Add your piece' : p.kind === 'challenge' ? `Challenge: ${p.challenge.title}, ${timing(p.challenge)}` : `${p.work.title} by ${credit(p.work)}`;

function Inside({ piece: p, small, tall, plain }: { /** Without the mark for video and sound. */ plain?: boolean; piece: Piece; small?: boolean; tall: number }): ReactNode {
  if (p.kind === 'add') return <View style={[s.fill, s.add]}><Plus size={32} color="#f6b022" /><T center w={700} color="#ffd27a" maxFontSizeMultiplier={1.15}>Your piece goes here</T></View>;
  if (p.kind === 'challenge') return <View style={[s.fill, { backgroundColor: '#d93b26', padding: 12, justifyContent: 'space-between' }]}><Trophy size={22} color="#fff" /><View><T head size={18} color="#fff" numberOfLines={3} maxFontSizeMultiplier={1.15}>{p.challenge.title}</T><T size={13} color="#fff" numberOfLines={1} maxFontSizeMultiplier={1.15}>{timing(p.challenge)}</T></View></View>;
  const w = p.work, [back, front] = TILES[hash(w.id) % TILES.length]!;
  if (w.mediaKind === 'text') return <View style={[s.fill, { backgroundColor: back, padding: small ? 0 : 12 }]}>{!small && <T head size={15} color={front} numberOfLines={Math.max(2, Math.floor((tall - 24) / 24))} maxFontSizeMultiplier={1.1}>{w.body}</T>}</View>;
  if (!w.thumbUrl) return <View style={[s.fill, { backgroundColor: back === '#f6b022' ? '#0b7f7a' : back, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: small ? 0 : 12 }]}>{!small && <><Play size={20} color="#fff" fill="#fff" /><Bars id={w.id} tall={Math.min(40, tall - 18)} /></>}</View>;
  return <Fragment><Picture uri={w.thumbUrl} style={s.fill} />{!small && !plain && (w.mediaKind === 'video' || w.mediaKind === 'audio') && <View style={s.badge}>{w.mediaKind === 'video' ? <Play size={15} color="#fff" fill="#fff" /> : <AudioLines size={17} color="#fff" />}</View>}</Fragment>;
}

/** One piece with its name on it, for canvases young enough to give each piece room. */
function Lit({ piece, tall, fresh, style, onOpen }: { piece: Piece; tall: number; fresh?: string; style?: StyleProp<ViewStyle>; onOpen: (p: Piece) => void }) {
  const w = piece.kind === 'work' ? piece.work : null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={said(piece)} onPress={() => onOpen(piece)} style={({ pressed }) => [{ height: tall, borderRadius: 20, overflow: 'hidden', opacity: pressed ? 0.8 : 1 }, style]}>
      {w?.mediaKind === 'text' ? <View style={[s.fill, { backgroundColor: PAPER, padding: 16 }]}><T head size={15} color={C.night} numberOfLines={Math.floor((tall - 90) / 21)} maxFontSizeMultiplier={1.1}>{w.body}</T></View>
        : <Inside piece={piece} tall={tall} plain />}
      {w && <>{w.mediaKind !== 'text' && <Scrim from={0.35} strong={0.9} color="#1a1433" />}<View style={{ position: 'absolute', left: 14, right: 12, bottom: 12 }}>
        {w.mediaKind !== 'text' && <T head size={18} color="#fff" numberOfLines={2} maxFontSizeMultiplier={1.15}>{w.title}</T>}<T size={13} color={w.mediaKind === 'text' ? '#4d4763' : C.deep} numberOfLines={1} maxFontSizeMultiplier={1.15}>{credit(w)}</T></View>{(w.mediaKind === 'video' || w.mediaKind === 'audio') && <View style={[s.badge, { bottom: undefined, top: 10, right: 10 }]}>{w.mediaKind === 'video' ? <Play size={15} color="#fff" fill="#fff" /> : <AudioLines size={17} color="#fff" />}</View>}</>}
      {piece.id === fresh && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 5, borderColor: C.main, borderRadius: 20 }]} />}
    </Pressable>
  );
}
const PAPER = '#fff6e2';
/** The piece in the light, at the top of every canvas. */
const star = (works: WorkCard[], fresh?: string) => works.find((w) => w.id === fresh) ?? works.find((w) => w.thumbUrl) ?? works[0];
const tallFor = (w: WorkCard, room: number, high: number) => Math.round(Math.min(high * 0.47, Math.max(room * 0.95, room / (w.thumbUrl && w.height ? w.width / w.height : 1))));
/** The first piece, in a frame on a block of gold. Its heart opens it, where a feeling can be given. */
function Star({ work: w, tall, fresh, head, under, onOpen }: { work: WorkCard; tall: number; fresh?: string; head?: ReactNode; under?: ReactNode; onOpen: (p: Piece) => void }) {
  const piece: Piece = { id: w.id, kind: 'work', work: w }, h = HUES.gold, words = w.mediaKind === 'text';
  return (
    <Block hue="gold" cuts={<Shape cut="corner" size={230} color={h.a} style={{ right: -46, top: -34 }} />} style={{ paddingTop: 18, paddingBottom: 20, gap: 14 }}>
      {head}
      <Pressable accessibilityRole="button" accessibilityLabel={said(piece)} onPress={() => onOpen(piece)} style={({ pressed }) => ({ marginHorizontal: 16, opacity: pressed ? 0.85 : 1 })}>
        <View style={{ height: tall, borderRadius: 30, borderBottomRightRadius: 110, overflow: 'hidden', borderWidth: w.id === fresh ? 5 : 0, borderColor: HUES.red.back, backgroundColor: HUES.teal.back }}>{words ? <View style={{ flex: 1, padding: 24, paddingBottom: 60 }}><T head size={21} color="#fff" numberOfLines={Math.floor((tall - 90) / 35)} maxFontSizeMultiplier={1.1}>{w.body}</T></View> : <Inside piece={piece} tall={tall} plain />}{(w.mediaKind === 'video' || w.mediaKind === 'audio') && <View style={[s.badge, { bottom: undefined, top: 16, right: 16 }]}>{w.mediaKind === 'video' ? <Play size={15} color="#fff" fill="#fff" /> : <AudioLines size={17} color="#fff" />}</View>}</View>
        <Drift ms={1100} to={{ size: 1.08 }} style={{ position: 'absolute', right: 0, top: tall - 56, width: 74, height: 74, borderRadius: 37, backgroundColor: HUES.red.back, alignItems: 'center', justifyContent: 'center' }}><Heart size={32} color={HUES.cream.back} fill={HUES.cream.back} /></Drift>
        <View style={{ paddingTop: 10, paddingRight: 84 }}>{!words && <T head size={27} color={h.ink} numberOfLines={2} maxFontSizeMultiplier={1.15}>{w.title}</T>}<T size={15} w={500} color={h.soft} numberOfLines={1} maxFontSizeMultiplier={1.15}>{credit(w)}</T></View>
      </Pressable>
      {under}
    </Block>
  );
}
const POEMS: Hue[] = ['teal', 'pink', 'blue'];
/** Somebody's words, as large as a picture. */
function Poem({ work: w, hue, onOpen }: { work: WorkCard; hue: Hue; onOpen: (p: Piece) => void }) {
  const h = HUES[hue], piece: Piece = { id: w.id, kind: 'work', work: w };
  return <Pressable accessibilityRole="button" accessibilityLabel={said(piece)} onPress={() => onOpen(piece)} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}><Block hue={hue} cuts={<Shape cut="eye" size={230} color={h.b} middle={h.a} style={{ right: -86, bottom: -92 }} />} style={{ padding: 22, paddingBottom: 26, gap: 10 }}><T head size={21} color={h.ink} numberOfLines={5} maxFontSizeMultiplier={1.15}>{w.body}</T><T size={15} w={500} color={h.soft} numberOfLines={1}>{credit(w)}</T></Block></Pressable>;
}
/** A full canvas: one piece in the light, and everyone else's around it. */
export function Full({ pieces, wide, high, fresh, head, under, onOpen }: { /** Right under the first piece. */ under?: ReactNode; /** Above it. */ head?: ReactNode; pieces: Piece[]; wide: number; high: number; fresh?: string; onOpen: (p: Piece) => void }) {
  const first = star(pieces.flatMap((p) => (p.kind === 'work' ? [p.work] : [])), fresh);
  if (!first) return <>{head}{under}<Quilt pieces={pieces} wide={wide} onOpen={onOpen} /></>;
  return <View><Star work={first} tall={tallFor(first, wide - 32, high * 0.86)} fresh={fresh} head={head} under={under} onOpen={onOpen} /><Quilt pieces={pieces.filter((p) => p.id !== first.id)} wide={wide} onOpen={onOpen} /></View>;
}
/** A canvas with only a few pieces: the newest in the light, pictures beside each other, words in blocks of their own, and room for one more. */
export function Young({ works, wide, high, mayAdd, challenge, fresh, head, under, onOpen }: { /** Right under the first piece. */ under?: ReactNode; /** Above it. */ head?: ReactNode; works: WorkCard[]; wide: number; /** The height of the screen. */ high: number; mayAdd: boolean; challenge?: ChallengeCard; fresh?: string; onOpen: (p: Piece) => void }) {
  const first = star(works, fresh), others = works.filter((w) => w !== first), poems = others.filter((w) => w.mediaKind === 'text'), rest: Piece[] = asPieces(others.filter((w) => w.mediaKind !== 'text')), room = wide - 24, half = (room - 10) / 2;
  if (!first) return <Stage first={mayAdd} wide={wide} high={high} onAdd={() => onOpen({ id: 'add', kind: 'add' })} under={under} />;
  if (challenge) rest.splice(1, 0, { id: `c-${challenge.id}`, kind: 'challenge', challenge });
  if (mayAdd) rest.push({ id: 'add', kind: 'add' });
  return <View><Star work={first} tall={tallFor(first, wide - 32, high * 0.86)} fresh={fresh} head={head} under={under} onOpen={onOpen} />
    {poems.map((w, i) => <Poem key={w.id} work={w} hue={POEMS[i % POEMS.length]!} onOpen={onOpen} />)}
    {rest.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12, paddingBottom: 0 }}>{rest.map((p, i) => { const alone = i === rest.length - 1 && i % 2 === 0; return <Lit key={p.id} piece={p} tall={alone ? (p.kind === 'work' ? 200 : 112) : 190} fresh={fresh} onOpen={onOpen} style={{ width: alone ? room : half }} />; })}</View>}</View>;
}
/** Before anyone has added anything: an empty stage with the light already on. */
function Stage({ wide, high, under, onAdd, first }: { first: boolean; under?: ReactNode; wide: number; high: number; onAdd: () => void }) {
  return (
    <><View style={{ height: Math.max(430, high * 0.58), overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 28, gap: 10 }}>
      <Shape cut="quarter" size={130} color={HUES.red.back} style={{ left: -36, top: 40 }} /><Shape cut="ring" size={90} color={HUES.teal.b} middle={C.canvas} style={{ right: -26, top: 150 }} />
      <Pool wide={wide} tall={Math.max(430, high * 0.58) - 150} />
      <Heading center size={27}>The light is on</Heading>
      <Button big icon={Plus} label={first ? 'Add the first piece' : 'Add another piece'} onPress={onAdd} style={{ marginTop: 8, paddingHorizontal: 28 }} />
    </View>{under && <View style={{ marginTop: 20 }}>{under}</View>}</>
  );
}

const day = (at: string) => Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
export const LEAST = 6;
export interface Canvas { name: string; works: WorkCard[] }
/** One canvas for each day. Quiet days join the days before them, so that a small theatre still makes something whole. */
export function canvases(all: WorkCard[]): Canvas[] {
  const works = [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), made: WorkCard[][] = [];
  for (const w of works) { const last = made.at(-1); if (last && (last.length < LEAST || day(last.at(-1)!.createdAt) === day(w.createdAt))) last.push(w); else made.push([w]); }
  if (made.length > 1 && made.at(-1)!.length < LEAST) made.at(-2)!.push(...made.pop()!);
  return made.map((ws) => { const from = day(ws.at(-1)!.createdAt), to = day(ws[0]!.createdAt), name = (n: number, at: string) => n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 7 ? new Date(at).toLocaleDateString('en-IN', { weekday: 'long' }) : new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return { name: from === to ? name(to, ws[0]!.createdAt) : to <= 0 ? 'Latest' : `${name(from, ws.at(-1)!.createdAt)} to ${name(to, ws[0]!.createdAt).replace(/^Y/, 'y')}`, works: ws }; });
}
export const asPieces = (works: WorkCard[]): Piece[] => works.map((work) => ({ id: work.id, kind: 'work', work }));

const s = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  add: { borderWidth: 2, borderStyle: 'dashed', borderColor: C.main, borderRadius: 5, backgroundColor: 'rgba(246,176,34,0.12)', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 6 },
  badge: { position: 'absolute', right: 8, bottom: 8, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(18,14,36,0.78)', alignItems: 'center', justifyContent: 'center' },
});
