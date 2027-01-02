import { useState, type ComponentType, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { Image, type ImageContentFit, type ImageStyle } from 'expo-image';
import { useHeaderHeight } from '@react-navigation/elements';
import { useRoute } from '@react-navigation/native';
import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Check as Tick, ChevronDown, ChevronRight, Info, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Profile } from '@kala/types';
import { messageOf, Toast } from '../lib/app';
import { sampleFace } from '../lib/backend';
import { hueOf } from '../lib/hue';
import { C, F, HUES, type Hue } from '../theme';
import { Block, Shape, type Cut } from './blocks';
import { Heading, T } from './text';

export type Icon = ComponentType<{ size?: number; color?: string; fill?: string }>;
const LOOK = {
  primary: { bg: C.main, fg: C.night, edge: C.main }, quiet: { bg: C.surface, fg: C.ink, edge: C.edge }, soft: { bg: C.soft, fg: C.deep, edge: C.soft },
  danger: { bg: C.danger, fg: C.night, edge: C.danger }, bare: { bg: 'transparent', fg: C.ink, edge: 'transparent' }, coral: { bg: C.terracotta, fg: '#fff', edge: C.terracotta },
  white: { bg: '#fff', fg: C.night, edge: '#fff' }, night: { bg: C.night, fg: '#fff', edge: C.night },
};
export type Look = keyof typeof LOOK;

interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> { label: string; look?: Look; icon?: Icon; busy?: boolean; wide?: boolean; /** For the one or two main things on a screen. */ big?: boolean; /** An icon behind the words. */ after?: Icon; style?: StyleProp<ViewStyle>; color?: string }
export function Button({ label, look = 'primary', icon: I, after: A, busy, wide, big, disabled, style, color, ...p }: ButtonProps) {
  const l = LOOK[look], fg = color ?? l.fg;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }} disabled={disabled || busy} {...p}
      style={({ pressed }) => [s.button, { backgroundColor: l.bg, borderColor: l.edge, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, wide && { alignSelf: 'stretch' }, big && { minHeight: 56, paddingHorizontal: 14 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : I && <I size={18} color={fg} />}
      <T size={big ? 18 : 15} w={600} color={fg} numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ flexShrink: 1 }}>{label}</T>{A && <A size={20} color={fg} />}
    </Pressable>
  );
}
export const IconButton = ({ label, icon: I, color = C.ink, fill, badge, disabled, ...p }: Omit<PressableProps, 'children' | 'style'> & { label: string; icon: Icon; color?: string; fill?: string; badge?: number }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} {...p} style={({ pressed }) => [s.iconButton, { opacity: disabled ? 0.3 : pressed ? 0.5 : 1 }]}>
    <I size={21} color={color} fill={fill ?? 'none'} />
    {!!badge && <View style={s.badge}><T size={12} w={700} color={C.night} maxFontSizeMultiplier={1}>{badge > 9 ? '9+' : badge}</T></View>}
  </Pressable>
);

/** Pictures come from links that change every hour, so they're remembered on the phone by the part that doesn't. */
export const Picture = ({ uri, label, fit = 'cover', top, blur, style }: { top?: boolean; /** For pictures that may upset whoever has to look. */ blur?: boolean; uri: string; label?: string; fit?: ImageContentFit; style?: StyleProp<ImageStyle> }) =>
  <Image source={uri.startsWith('http') ? { uri, cacheKey: uri.split('?')[0]! } : { uri }} blurRadius={blur ? 40 : 0} contentFit={fit} contentPosition={top ? 'top' : 'center'} transition={150} accessible={!!label} accessibilityLabel={label} style={style} />;

const TINTS = ['#315b4c', '#a4502f', '#2f5a78', '#7a4a6d', '#7d6120', '#8c3a3f'];
export function Avatar({ person, size = 40 }: { person: Profile; size?: number }) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  const face = person.avatarUrl ?? sampleFace(person.username);
  if (face) return <Picture uri={face} style={round} />;
  const tint = TINTS[[...person.id].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];
  return <View style={[round, s.centre, { backgroundColor: tint }]}><T size={size * 0.42} w={600} color="#fff" maxFontSizeMultiplier={1}>{[...(person.displayName || '?')][0]}</T></View>;
}
export const Pill = ({ children, bg = C.main, color = C.night, icon: I }: { children: string; bg?: string; color?: string; icon?: Icon }) => (
  <View style={[s.pill, { backgroundColor: bg }]}>{I && <I size={13} color={color} />}<T size={13} w={500} color={color} numberOfLines={1} style={{ flexShrink: 1 }}>{children}</T></View>
);
export const Founding = () => <Pill>Founding member</Pill>;

/** An "i" that opens an explanation in a small pop-up. Never opens by itself. What people must know before they act stays on the page. */
export function Tip({ title, children, color = C.muted }: { title: string; children: string; color?: string }) {
  const [open, setOpen] = useState(false), close = () => setOpen(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`What’s this? ${title}`} hitSlop={6} onPress={() => setOpen(true)} style={({ pressed }) => ({ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}><Info size={20} color={color} /></Pressable>
      {open && <Modal transparent visible animationType="fade" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
          <Pressable accessibilityLabel="Close" onPress={close} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,5,20,0.75)' }]} />
          <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 360, maxHeight: '80%', borderRadius: 28, backgroundColor: '#fff', padding: 22, gap: 14 }}>
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}><Heading size={21} color={C.night} style={{ lineHeight: 26 }}>{title}</Heading><T size={15} color="#4d4763">{children}</T></ScrollView>
            <Button big wide label="Got it" onPress={close} />
          </View>
        </View>
      </Modal>}
    </>
  );
}

/** A panel that slides up from the bottom. */
export function Sheet({ title, tip, onClose, children }: { title: string; tip?: string; onClose: () => void; children: ReactNode }) {
  const inset = useSafeAreaInsets();
  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,5,20,0.7)' }]} />
        <View accessibilityViewIsModal style={[s.sheet, { marginTop: inset.top + 24 }]}>
          <View style={s.sheetHead}><View style={[s.tipped, { flex: 1 }]}><Heading size={18} style={{ flexShrink: 1 }}>{title}</Heading>{!!tip && <Tip title={title}>{tip}</Tip>}</View><IconButton label="Close" icon={X} onPress={onClose} /></View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: inset.bottom + 20, gap: 16 }}>{children}</ScrollView>
        </View>
        <Toast />
      </KeyboardAvoidingView>
    </Modal>
  );
}
/** A short list of things to do, behind the three dots. */
export function Menu({ title, items, onClose }: { title: string; items: { label: string; icon: Icon; onPress: () => void; danger?: boolean }[]; onClose: () => void }) {
  return <Sheet title={title} onClose={onClose}><View>{items.map(({ label, icon: I, onPress, danger }) => (
    <Pressable key={label} accessibilityRole="button" onPress={() => { onClose(); onPress(); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, opacity: pressed ? 0.5 : 1 })}><I size={23} color={danger ? C.danger : C.ink} /><T size={18} color={danger ? C.danger : C.ink}>{label}</T></Pressable>))}</View></Sheet>;
}
/** Two to four views of one page, side by side. */
export function Tabs<K extends string>({ tabs, now, onChange }: { tabs: readonly (readonly [K, string])[]; now: K; onChange: (k: K) => void }) {
  return <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderRadius: 27, padding: 4, backgroundColor: '#1d1348', marginBottom: 20 }}>{tabs.map(([k, label]) => (
    <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: now === k }} onPress={() => onChange(k)} style={{ flexGrow: 1, minHeight: 46, paddingHorizontal: 8, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: now === k ? '#fff' : 'transparent' }}><T size={13} w={600} color={now === k ? C.night : '#d8d1ea'} numberOfLines={1} maxFontSizeMultiplier={1.15}>{label}</T></Pressable>))}</View>;
}
export const Confirm = ({ title, children, action, onYes, onClose }: { title: string; children: ReactNode; action: string; onYes: () => void; onClose: () => void }) => (
  <Sheet title={title} onClose={onClose}><T color={C.muted}>{children}</T><Button look="danger" wide label={action} onPress={onYes} /><Button look="bare" wide label="Cancel" onPress={onClose} /></Sheet>
);

export const Field = ({ label, hint, tip, children }: { label: string; /** What people must know, always in sight. */ hint?: ReactNode; /** Anything else, behind an "i". */ tip?: string; children: ReactNode }) => (
  <View><View style={[s.tipped, { marginBottom: tip ? 0 : 6 }]}><T w={500} style={{ flexShrink: 1 }}>{label}</T>{!!tip && <Tip title={label.replace(' (optional)', '')}>{tip}</Tip>}</View>{children}{hint ? typeof hint === 'string' ? <T size={13} color={C.muted} style={{ marginTop: 6 }}>{hint}</T> : hint : null}</View>
);
export function Input({ rows, style, ...p }: TextInputProps & { rows?: number; style?: StyleProp<TextStyle> }) {
  const [on, setOn] = useState(false);
  return <TextInput placeholderTextColor="#9f97c2" maxFontSizeMultiplier={1.6} multiline={!!rows} {...p} onFocus={(e) => { setOn(true); p.onFocus?.(e); }} onBlur={(e) => { setOn(false); p.onBlur?.(e); }}
    style={[s.input, on && { borderColor: C.main, borderWidth: 2, paddingHorizontal: 13 }, rows ? { minHeight: rows * 23 + 24, textAlignVertical: 'top', paddingTop: 11 } : null, style]} />;
}
export const Check = ({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) => (
  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onChange(!on)} style={s.check}>
    <View style={[s.box, on && { backgroundColor: C.main, borderColor: C.main }]}>{on && <Tick size={16} color={C.night} />}</View><T style={{ flex: 1 }}>{children}</T>
  </Pressable>
);
export const Radio = ({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) => (
  <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress} style={s.radioRow}>
    <View style={[s.radio, on && { borderColor: C.main, borderWidth: 7 }]} /><T style={{ flex: 1 }}>{label}</T>
  </Pressable>
);
export const Chip = ({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[s.chip, on && { backgroundColor: C.main, borderColor: C.main }]}><T color={on ? C.night : C.ink}>{label}</T></Pressable>
);
export const Chips = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;

/** A choice from a list, opened as a sheet. */
export function Select<V extends string>({ label, value, options, onChange, placeholder = 'Choose one' }: { label: string; value: V | ''; options: readonly (readonly [V, string])[]; onChange: (v: V) => void; placeholder?: string }) {
  const [open, setOpen] = useState(false), chosen = options.find(([v]) => v === value)?.[1];
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${chosen ?? placeholder}`} onPress={() => setOpen(true)} style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
        <T numberOfLines={1} style={{ flex: 1 }} color={chosen ? C.ink : '#c3b8ea'}>{chosen ?? placeholder}</T><ChevronDown size={18} color={C.muted} />
      </Pressable>
      {open && <Sheet title={label} onClose={() => setOpen(false)}><View>{options.map(([v, l]) => <Radio key={v} label={l} on={v === value} onPress={() => { onChange(v); setOpen(false); }} />)}</View></Sheet>}
    </>
  );
}

export const Empty = ({ title, tip, children, action }: { title: string; tip?: string; children?: ReactNode; action?: ReactNode }) => (
  <View style={s.empty}><Shape still cut="quarter" size={96} color={HUES.plum.b} style={{ left: -20, top: -26 }} /><Shape still cut="ring" size={74} color={HUES.plum.a} middle={HUES.plum.back} style={{ right: -20, bottom: -24 }} /><View style={[s.tipped, { justifyContent: 'center' }]}><Heading size={21} center style={{ flexShrink: 1 }}>{title}</Heading>{!!tip && <Tip title={title}>{tip}</Tip>}</View>{!!children && <T center color={C.deep}>{children}</T>}{action && <View style={{ marginTop: 8, alignItems: 'center' }}>{action}</View>}</View>
);
/** Loading, error and ready states for anything fetched. */
export function Load<X>({ q, children }: { q: UseQueryResult<X>; children: (data: X) => ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.isError) return <Empty title={messageOf(q.error)} action={<Button look="quiet" label="Try again" onPress={() => q.refetch()} />} />;
  return <ActivityIndicator accessibilityLabel="Loading" color={C.main} size="large" style={{ marginVertical: 80 }} />;
}

/** A page that scrolls, refreshes when pulled, and keeps the field being typed in above the keyboard. */
export function Page({ children, top, foot, bare, back = C.canvas }: { children: ReactNode; top?: ReactNode; /** No margins, for pictures from edge to edge. */ bare?: boolean; /** Stays at the bottom of the screen. */ foot?: ReactNode; back?: string }) {
  const client = useQueryClient(), inset = useSafeAreaInsets(), header = useHeaderHeight();
  const [pulling, setPulling] = useState(false);
  const refresh = async () => { setPulling(true); await client.refetchQueries({ type: 'active' }).catch(() => {}); setPulling(false); };
  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} keyboardVerticalOffset={header} style={{ flex: 1, backgroundColor: back }}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={C.main} colors={[C.main]} />} contentContainerStyle={{ paddingBottom: foot || bare ? 0 : inset.bottom + 40 }}>
        {top}{bare ? children : <View style={{ padding: 16, paddingTop: 20 }}>{children}</View>}
      </ScrollView>{foot}
    </KeyboardAvoidingView>
  );
}
/** A page's name. Pages with a colour of their own have it on a block that carries on from the bar above. */
export function Title({ children, sub, tip }: { children: string; sub?: string; tip?: string }) {
  const hue = hueOf(useRoute()), h = hue && HUES[hue];
  const words = <><View style={s.tipped}><Heading size={27} color={h?.ink} style={{ flexShrink: 1 }}>{children}</Heading>{!!tip && <Tip title={children} color={h?.soft}>{tip}</Tip>}</View>{!!sub && <T size={15} color={h ? h.soft : C.muted} style={{ marginTop: 8 }}>{sub}</T>}</>;
  if (!hue || !h) return <View style={{ marginBottom: 20 }}>{words}</View>;
  return <Block hue={hue} cuts={<><Shape cut="quarter" size={120} color={h.a} style={{ right: -22, bottom: -34 }} /><Shape cut="ring" size={58} color={h.b} middle={h.back} style={{ right: 92, top: -26 }} /></>} style={{ marginHorizontal: -16, marginTop: -20, marginBottom: 20, paddingLeft: 16, paddingRight: 110, paddingTop: 6, paddingBottom: 24, minHeight: 92, justifyContent: 'center' }}>{words}</Block>;
}
/** A section with nothing in it isn't shown. */
export const Section = ({ title, show, more, children }: { title: string; show: number; more?: () => void; children: ReactNode }) => show ? (
  <View style={{ marginBottom: 40 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, marginBottom: 16 }}><Heading size={21} style={{ flex: 1 }}>{title}</Heading>{more && <T accessibilityRole="link" accessibilityLabel={`See all, ${title}`} suppressHighlighting onPress={more} w={500} color={C.main} style={{ textDecorationLine: 'underline', paddingVertical: 8 }}>See all</T>}</View>
    {children}
  </View>
) : null;
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, style]}>{children}</View>;
export const Notice = ({ children }: { children: string }) => <View accessibilityRole="alert" style={s.notice}><T color={C.night}>{children}</T></View>;

/** A big, plain choice: a coloured square and a few words. */
export const Way = ({ label, sub, icon: I, back, onPress }: { label: string; sub?: string; icon: Icon; back: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 16, backgroundColor: C.surface, padding: 14, opacity: pressed ? 0.6 : 1 })}><View style={{ width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: back }}><I size={27} color="#fff" /></View><View style={{ flex: 1 }}><T size={18} w={600}>{label}</T>{!!sub && <T size={13} color={C.muted}>{sub}</T>}</View><ChevronRight size={22} color={C.muted} /></Pressable>
);

/** One of a few big choices, two beside each other, each in a colour of its own. */
export function Tile2({ label, sub, count, icon: I, hue, cut, full, onPress }: { label: string; sub?: string; /** How many are inside. Nothing shows for none. */ count?: number; icon: Icon; hue: Hue; cut: Cut; /** Taller, for the choices a page is about. */ full?: boolean; onPress: () => void }) {
  const h = HUES[hue], size = full ? 100 : 84;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={sub ? `${label}. ${sub}` : count ? `${label}, ${count}` : label} onPress={onPress} style={({ pressed }) => ({ flexBasis: '47%', flexGrow: 1, minHeight: full ? 150 : 118, borderRadius: 24, overflow: 'hidden', padding: 16, gap: 10, justifyContent: 'space-between', backgroundColor: h.back, opacity: pressed ? 0.75 : 1 })}>
      <Shape still cut={cut} size={size} color={h.a} middle={h.back} style={{ right: -26, top: -16 }} />
      <I size={full ? 38 : 28} color={h.ink} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}><View style={{ flex: 1 }}><T head size={18} color={h.ink} numberOfLines={2} maxFontSizeMultiplier={1.2}>{label}</T>{!!sub && <T size={13} color={h.soft} numberOfLines={1} maxFontSizeMultiplier={1.2}>{sub}</T>}</View>{!!count && <T size={18} w={700} color={h.ink} maxFontSizeMultiplier={1.2}>{count.toLocaleString('en-IN')}</T>}</View>
    </Pressable>
  );
}
/** A few `Tile2`s. */
export const Tiles = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{children}</View>;

const s = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  tipped: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  button: { minHeight: 46, paddingHorizontal: 20, borderRadius: 28, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 1, right: 0, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, backgroundColor: C.main, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', gap: 4, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 2 },
  sheet: { backgroundColor: '#3a2a78', borderTopLeftRadius: 20, borderTopRightRadius: 20, flexShrink: 1 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 20, paddingRight: 8, paddingVertical: 12 },
  input: { minHeight: 52, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, fontFamily: F[400], color: C.ink, backgroundColor: C.surface, borderWidth: 1, borderColor: C.edge, borderRadius: 14 },
  check: { flexDirection: 'row', gap: 12, minHeight: 44, paddingVertical: 10 },
  box: { width: 22, height: 22, marginTop: 1, borderRadius: 5, borderWidth: 1.5, borderColor: '#c3b8ea', alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#c3b8ea' },
  chip: { minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: C.edge, backgroundColor: C.surface, paddingHorizontal: 16 },
  empty: { borderRadius: 24, overflow: 'hidden', backgroundColor: HUES.plum.back, paddingHorizontal: 24, paddingVertical: 40, gap: 8 },
  notice: { borderRadius: 12, backgroundColor: C.main, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 16 },
});
