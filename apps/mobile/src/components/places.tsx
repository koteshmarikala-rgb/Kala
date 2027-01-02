import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { Discipline, PlaceCard } from '@kala/types';
import { track } from '@kala/analytics';
import { api, plural, useAct, useScreenQuery, useSession } from '../lib/app';
import { C } from '../theme';
import { T } from './text';
import { Button, Chip, Chips, Field, Input, Picture, Sheet } from './ui';

/** With an art form, the counts and pictures are of that alone. */
export const usePlaces = (theatreId: string | undefined, art: Discipline | null = null) => { const { data: me } = useSession(); return useScreenQuery({ queryKey: ['places', theatreId, art, me?.id], queryFn: () => api.places(theatreId!, art ? { discipline: art } : {}), enabled: !!theatreId, placeholderData: (old, q) => (q?.queryKey[1] === theatreId ? old : undefined) }); };

export type Spot = { x: number; y: number };
/** Spots spread over the map like bricks, two across so that names don't touch, for places nobody has positioned. */
const SPOTS: Spot[] = Array.from({ length: 16 }, (_, row) => (row % 2 ? [0.4, 0.95] : [0.05, 0.6]).map((x) => ({ x, y: (row + 0.5) / 16 }))).flat();
/** The emptiest spot on the map. Up and down count for more, because a map is taller than it's wide. */
export function freeSpot(taken: Spot[]): Spot {
  const room = (s: Spot) => Math.min(...taken.map((t) => Math.hypot(s.x - t.x, (s.y - t.y) * 1.8)));
  return taken.length ? SPOTS.reduce((best, s) => (room(s) > room(best) + 1e-6 ? s : best)) : { x: 0.5, y: 0.45 };
}
/** Where each place is drawn. Those without a position fill the gaps, always in the same order. */
export function settle(ps: PlaceCard[]): (PlaceCard & Spot)[] {
  const out: (PlaceCard & Spot)[] = [];
  for (const p of ps) if (p.x !== null && p.y !== null) out.push({ ...p, x: p.x, y: p.y });
  for (const p of [...ps].sort((a, b) => a.id.localeCompare(b.id))) if (p.x === null || p.y === null) out.push({ ...p, ...freeSpot(out) });
  return out;
}

/** The same place always gets the same numbers, so the drawing doesn't change between visits. */
const dice = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
/** A drawn ground with paths between the places. It's an illustration, not a measured map. */
export function Ground({ dots, wide, tall }: { /** In points from the top left. */ dots: Spot[]; wide: number; tall: number }) {
  const key = dots.map((d) => `${Math.round(d.x)},${Math.round(d.y)}`).join(' ');
  const { roads, blocks, trees } = useMemo(() => {
    const at = key ? key.split(' ').map((s) => { const [x, y] = s.split(',').map(Number) as [number, number]; return { x, y }; }) : [], far = (x: number, y: number) => Math.min(Infinity, ...at.map((d) => Math.hypot(d.x - x, d.y - y)));
    const roll = dice(7), paths: string[] = [], joined = at.slice(0, 1), left = at.slice(1);
    // Each place is joined to the nearest one that's already on a path.
    while (left.length) {
      let best = [0, 0, Infinity] as [number, number, number];
      left.forEach((a, i) => joined.forEach((b, j) => { const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < best[2]) best = [i, j, d]; }));
      const [a] = left.splice(best[0], 1), b = joined[best[1]]!;
      paths.push(`M${b.x} ${b.y}Q${(a!.x + b.x) / 2 + (roll() - 0.5) * 50} ${(a!.y + b.y) / 2 + (roll() - 0.5) * 50} ${a!.x} ${a!.y}`);
      joined.push(a!);
    }
    const mid = tall * 0.56, main = [`M-20 ${mid + 30}C${wide * 0.25} ${mid - 14} ${wide * 0.6} ${mid + 34} ${wide + 20} ${mid - 16}`, `M${wide * 0.55} -20C${wide * 0.6} ${tall * 0.3} ${wide * 0.48} ${tall * 0.55} ${wide * 0.58} ${tall + 20}`];
    const buildings: { x: number; y: number; w: number; h: number; turn: number }[] = [], green: { x: number; y: number; r: number }[] = [];
    for (let y = 130; y < tall; y += 96) for (let x = 18; x < wide; x += 104) { const w = 58 + roll() * 28, h = 44 + roll() * 26, px = x + roll() * 16, py = y + roll() * 18, turn = roll() * 8 - 4; if (roll() < 0.72) buildings.push({ x: px, y: py, w, h, turn }); else for (let i = 0; i < 3; i++) { const r = 9 + roll() * 6; if (far(px + i * 19, py + (i % 2) * 15) > 50) green.push({ x: px + i * 19, y: py + (i % 2) * 15, r }); } }
    return { roads: [...main.map((d) => [d, 15] as const), ...paths.map((d) => [d, 9] as const)], blocks: buildings, trees: green };
  }, [key, wide, tall]);
  return (
    <Svg width={wide} height={tall}>
      <Rect width={wide} height={tall} fill="#433189" />
      <Path d={`M-10 78C${wide * 0.2} 66 ${wide * 0.32} 112 ${wide * 0.5} 100S${wide * 0.84} 30 ${wide + 10} 48V-10H-10Z`} fill="#2b62c4" />
      {blocks.map((b, i) => <Rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill="#553fa8" transform={`rotate(${b.turn} ${b.x + b.w / 2} ${b.y + b.h / 2})`} />)}
      {roads.map(([d, w]) => <Path key={d} d={d} stroke="#7a63cf" strokeWidth={w} strokeLinecap="round" fill="none" />)}
      {trees.map((t, i) => <Circle key={i} cx={t.x} cy={t.y} r={t.r} fill="#14a292" />)}
    </Svg>
  );
}

const LONGEST = 40;
/** Adds a place by name, or gives one a new name. */
export function PlaceForm({ theatreId, place, onDone, onClose }: { theatreId: string; place?: PlaceCard; onDone?: (id: string) => void; onClose: () => void }) {
  const { act } = useAct(), [name, setName] = useState(place?.name ?? ''), [busy, setBusy] = useState(false), { data: all } = usePlaces(theatreId);
  const save = async () => {
    setBusy(true);
    const id = await act(() => (place ? api.savePlace(theatreId, { name: name.trim(), x: place.x, y: place.y }, place.id) : api.savePlace(theatreId, { name: name.trim(), ...freeSpot(settle(all ?? [])) })), place ? 'Saved.' : 'It’s on the map.');
    setBusy(false);
    if (!id) return;
    if (!place) track('place_add', {});
    onDone?.(id); onClose();
  };
  return (
    <Sheet title={place ? 'Rename this place' : 'Add a place'} onClose={onClose}>
      <Field label="What do people call it?" hint={place ? undefined : 'Not a home, or anywhere private.'} tip={place ? undefined : 'Somewhere people make or show things, such as the canteen or the open-air theatre.'}><Input accessibilityLabel="Name of the place" autoFocus maxLength={LONGEST} placeholder="Open-air theatre" value={name} onChangeText={setName} /></Field>
      <Button wide big busy={busy} disabled={!name.trim()} label={place ? 'Save' : 'Put it on the map'} onPress={save} />
    </Sheet>
  );
}

/** Where a piece was made. It's always a choice, and never comes from the phone's location. */
export function PlaceInput({ theatreId, value, onChange }: { theatreId: string; value: string | null; onChange: (id: string | null) => void }) {
  const { data: all, isError } = usePlaces(theatreId), [adding, setAdding] = useState(false);
  if (!all || isError) return null;
  return (
    <Field label="Where was it made? (optional)" tip="It shows on the map at that place. KALA never uses your phone’s location.">
      <Chips>{all.map((p) => <Chip key={p.id} label={p.name} on={value === p.id} onPress={() => onChange(value === p.id ? null : p.id)} />)}<Chip label="Add a place" on={false} onPress={() => setAdding(true)} /></Chips>
      {adding && <PlaceForm theatreId={theatreId} onDone={onChange} onClose={() => setAdding(false)} />}
    </Field>
  );
}

const TOP = 84;
/** The part of the drawing that places may stand on, clear of the edges and of what covers the bottom. */
export const onMap = (s: Spot, wide: number, tall: number, below: number): Spot => ({ x: 62 + s.x * (wide - 124), y: TOP + s.y * (tall - TOP - below) });
/** One place on the map: its newest picture, how many works, and its name. */
export function Pin({ p, at, on, onPress }: { p: PlaceCard; at: Spot; on: boolean; onPress?: () => void }) {
  const size = 68 + Math.min(28, p.count * 6), uri = p.latest.find((w) => w.thumbUrl)?.thumbUrl;
  return (
    <Pressable disabled={!onPress} accessibilityRole="button" accessibilityLabel={`${p.name}, ${plural(p.count, 'work')}`} accessibilityState={{ selected: on }} onPress={onPress} style={{ position: 'absolute', left: at.x - 62, top: at.y - size / 2, width: 124, alignItems: 'center', zIndex: on ? 1 : 0 }}>
      <View style={[{ width: size, height: size, borderRadius: 22, borderWidth: 3, borderColor: on ? C.main : '#fff', overflow: 'hidden', backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }, on && { boxShadow: '0 0 34px 10px rgba(246,176,34,0.55)' }]}>{uri ? <Picture uri={uri} style={{ width: '100%', height: '100%' }} /> : <T head size={21} color={C.muted}>{[...p.name][0]}</T>}</View>
      {p.count > 0 && <View style={{ position: 'absolute', left: 62 + size / 2 - 15, top: -11, minWidth: 27, height: 27, paddingHorizontal: 6, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.main : '#fff' }}><T size={14} w={700} color={C.night} maxFontSizeMultiplier={1}>{p.count}</T></View>}
      <T size={13} w={600} center numberOfLines={2} maxFontSizeMultiplier={1.1} style={{ marginTop: 4, textShadowColor: C.canvas, textShadowRadius: 6 }}>{p.name}</T>
    </Pressable>
  );
}

/** For directors: tap where a place belongs. */
export function MovePlace({ theatreId, id, onClose }: { theatreId: string; id: string; onClose: () => void }) {
  const { act } = useAct(), { data: all } = usePlaces(theatreId), { width } = useWindowDimensions(), [to, setTo] = useState<Spot | null>(null), [busy, setBusy] = useState(false);
  const wide = width - 40, tall = Math.round(wide * 1.35), ps = settle(all ?? []).map((p) => (p.id === id && to ? { ...p, ...to } : p)), dots = ps.map((p) => onMap(p, wide, tall, 60)), here = ps.find((p) => p.id === id);
  const put = (x: number, y: number) => { const fit = (v: number) => Math.min(1, Math.max(0, v)); setTo({ x: fit((x - 62) / (wide - 124)), y: fit((y - TOP) / (tall - TOP - 60)) }); };
  const save = async () => { setBusy(true); const ok = await act(() => api.savePlace(theatreId, { name: here!.name, x: to!.x, y: to!.y }, id), 'Moved.'); setBusy(false); if (ok) onClose(); };
  return (
    <Sheet title="Move it on the map" onClose={onClose}>
      <T color={C.muted}>Tap where {here?.name ?? 'it'} belongs.</T>
      <View style={{ width: wide, height: tall, borderRadius: 18, overflow: 'hidden' }}>
        <Ground dots={dots} wide={wide} tall={tall} />{ps.map((p, i) => <Pin key={p.id} p={p} at={dots[i]!} on={p.id === id} />)}
        {/* On top of everything, so that a tap on another place counts too. */}
        <View accessible accessibilityRole="image" accessibilityLabel={`Map. Tap to choose where ${here?.name ?? 'the place'} goes`} onStartShouldSetResponder={() => true} onResponderRelease={({ nativeEvent: e }) => put(e.locationX, e.locationY)} style={[StyleSheet.absoluteFill, { zIndex: 2 }]} />
      </View>
      <Button wide big busy={busy} disabled={!to} label="Keep it here" onPress={save} />
    </Sheet>
  );
}
