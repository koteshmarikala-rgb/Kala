import { useState, type ComponentType, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { Image, type ImageContentFit, type ImageStyle } from 'expo-image';
import { useHeaderHeight } from '@react-navigation/elements';
import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Check as Tick, ChevronDown, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Profile } from '@kala/types';
import { messageOf, Toast } from '../lib/app';
import { sampleFace } from '../lib/backend';
import { C, F } from '../theme';
import { Heading, T } from './text';

export type Icon = ComponentType<{ size?: number; color?: string; fill?: string }>;
const LOOK = {
  primary: { bg: C.green, fg: '#fff', edge: C.green }, quiet: { bg: C.surface, fg: C.ink, edge: C.edge }, soft: { bg: C.greenSoft, fg: C.greenDeep, edge: C.greenSoft },
  danger: { bg: C.danger, fg: '#fff', edge: C.danger }, bare: { bg: 'transparent', fg: C.ink, edge: 'transparent' }, gold: { bg: C.marigold, fg: C.ink, edge: C.marigold },
  ink: { bg: C.ink, fg: C.canvas, edge: C.ink }, dark: { bg: 'transparent', fg: '#fff', edge: 'rgba(255,255,255,0.5)' },
};
export type Look = keyof typeof LOOK;

interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> { label: string; look?: Look; icon?: Icon; busy?: boolean; wide?: boolean; style?: StyleProp<ViewStyle>; color?: string }
export function Button({ label, look = 'primary', icon: I, busy, wide, disabled, style, color, ...p }: ButtonProps) {
  const l = LOOK[look], fg = color ?? l.fg;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }} disabled={disabled || busy} {...p}
      style={({ pressed }) => [s.button, { backgroundColor: l.bg, borderColor: l.edge, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, wide && { alignSelf: 'stretch' }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : I && <I size={18} color={fg} />}
      <T w={500} color={fg} numberOfLines={1} style={{ flexShrink: 1 }}>{label}</T>
    </Pressable>
  );
}
export const IconButton = ({ label, icon: I, color = C.ink, fill, badge, disabled, ...p }: Omit<PressableProps, 'children' | 'style'> & { label: string; icon: Icon; color?: string; fill?: string; badge?: number }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} {...p} style={({ pressed }) => [s.iconButton, { opacity: disabled ? 0.3 : pressed ? 0.5 : 1 }]}>
    <I size={21} color={color} fill={fill ?? 'none'} />
    {!!badge && <View style={s.badge}><T size={12} w={600} color="#fff" maxFontSizeMultiplier={1}>{badge > 9 ? '9+' : badge}</T></View>}
  </Pressable>
);

/** Pictures come from links that change every hour, so they're remembered on the phone by the part that doesn't. */
export const Picture = ({ uri, label, fit = 'cover', top, style }: { top?: boolean; uri: string; label?: string; fit?: ImageContentFit; style?: StyleProp<ImageStyle> }) =>
  <Image source={uri.startsWith('http') ? { uri, cacheKey: uri.split('?')[0]! } : { uri }} contentFit={fit} contentPosition={top ? 'top' : 'center'} transition={150} accessible={!!label} accessibilityLabel={label} style={style} />;

const TINTS = ['#315b4c', '#a4502f', '#2f5a78', '#7a4a6d', '#7d6120', '#8c3a3f'];
export function Avatar({ person, size = 40 }: { person: Profile; size?: number }) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  const face = person.avatarUrl ?? sampleFace(person.username);
  if (face) return <Picture uri={face} style={round} />;
  const tint = TINTS[[...person.id].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];
  return <View style={[round, s.centre, { backgroundColor: tint }]}><T size={size * 0.42} w={600} color="#fff" maxFontSizeMultiplier={1}>{[...(person.displayName || '?')][0]}</T></View>;
}
export const Pill = ({ children, bg = C.marigold, color, icon: I }: { children: string; bg?: string; color?: string; icon?: Icon }) => (
  <View style={[s.pill, { backgroundColor: bg }]}>{I && <I size={13} color={color ?? C.ink} />}<T size={14} w={500} color={color} numberOfLines={1} style={{ flexShrink: 1 }}>{children}</T></View>
);
export const Founding = () => <Pill>Founding creator</Pill>;

/** A panel that slides up from the bottom. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const inset = useSafeAreaInsets();
  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(32,32,31,0.5)' }]} />
        <View accessibilityViewIsModal style={[s.sheet, { marginTop: inset.top + 24 }]}>
          <View style={s.sheetHead}><Heading size={22} style={{ flex: 1 }}>{title}</Heading><IconButton label="Close" icon={X} onPress={onClose} /></View>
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
  return <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: C.line, marginHorizontal: -16, paddingHorizontal: 8, marginBottom: 20 }}>{tabs.map(([k, label]) => (
    <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: now === k }} onPress={() => onChange(k)} style={{ flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', marginBottom: -1, borderBottomWidth: 3, borderColor: now === k ? C.ink : 'transparent' }}><T w={now === k ? 600 : 400} color={now === k ? C.ink : C.muted} numberOfLines={1} maxFontSizeMultiplier={1.2}>{label}</T></Pressable>))}</View>;
}
export const Confirm = ({ title, children, action, onYes, onClose }: { title: string; children: ReactNode; action: string; onYes: () => void; onClose: () => void }) => (
  <Sheet title={title} onClose={onClose}><T color={C.muted}>{children}</T><Button look="danger" wide label={action} onPress={onYes} /><Button look="bare" wide label="Cancel" onPress={onClose} /></Sheet>
);

export const Field = ({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) => (
  <View><T w={500} style={{ marginBottom: 6 }}>{label}</T>{children}{hint ? typeof hint === 'string' ? <T size={14} color={C.muted} style={{ marginTop: 6 }}>{hint}</T> : hint : null}</View>
);
export function Input({ rows, style, ...p }: TextInputProps & { rows?: number; style?: StyleProp<TextStyle> }) {
  const [on, setOn] = useState(false);
  return <TextInput placeholderTextColor="#8b877c" maxFontSizeMultiplier={1.6} multiline={!!rows} {...p} onFocus={(e) => { setOn(true); p.onFocus?.(e); }} onBlur={(e) => { setOn(false); p.onBlur?.(e); }}
    style={[s.input, on && { borderColor: C.green, borderWidth: 2, paddingHorizontal: 13 }, rows ? { minHeight: rows * 23 + 24, textAlignVertical: 'top', paddingTop: 11 } : null, style]} />;
}
export const Check = ({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) => (
  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onChange(!on)} style={s.check}>
    <View style={[s.box, on && { backgroundColor: C.green, borderColor: C.green }]}>{on && <Tick size={16} color="#fff" />}</View><T style={{ flex: 1 }}>{children}</T>
  </Pressable>
);
export const Radio = ({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) => (
  <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress} style={s.radioRow}>
    <View style={[s.radio, on && { borderColor: C.green, borderWidth: 7 }]} /><T style={{ flex: 1 }}>{label}</T>
  </Pressable>
);
export const Chip = ({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[s.chip, on && { backgroundColor: C.green, borderColor: C.green }]}><T color={on ? '#fff' : C.ink}>{label}</T></Pressable>
);
export const Chips = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;

/** A choice from a list, opened as a sheet. */
export function Select<V extends string>({ label, value, options, onChange, placeholder = 'Choose one' }: { label: string; value: V | ''; options: readonly (readonly [V, string])[]; onChange: (v: V) => void; placeholder?: string }) {
  const [open, setOpen] = useState(false), chosen = options.find(([v]) => v === value)?.[1];
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${chosen ?? placeholder}`} onPress={() => setOpen(true)} style={[s.input, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
        <T numberOfLines={1} style={{ flex: 1 }} color={chosen ? C.ink : '#8b877c'}>{chosen ?? placeholder}</T><ChevronDown size={18} color={C.muted} />
      </Pressable>
      {open && <Sheet title={label} onClose={() => setOpen(false)}><View>{options.map(([v, l]) => <Radio key={v} label={l} on={v === value} onPress={() => { onChange(v); setOpen(false); }} />)}</View></Sheet>}
    </>
  );
}

export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <View style={s.empty}><T size={20} w={600} center>{title}</T>{!!children && <T center color={C.greenDeep}>{children}</T>}{action && <View style={{ marginTop: 8, alignItems: 'center' }}>{action}</View>}</View>
);
/** Loading, error and ready states for anything fetched. */
export function Load<X>({ q, children }: { q: UseQueryResult<X>; children: (data: X) => ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.isError) return <Empty title={messageOf(q.error)} action={<Button look="quiet" label="Try again" onPress={() => q.refetch()} />} />;
  return <ActivityIndicator accessibilityLabel="Loading" color={C.green} size="large" style={{ marginVertical: 80 }} />;
}

/** A page that scrolls, refreshes when pulled, and keeps the field being typed in above the keyboard. */
export function Page({ children, top }: { children: ReactNode; top?: ReactNode }) {
  const client = useQueryClient(), inset = useSafeAreaInsets(), header = useHeaderHeight();
  const [pulling, setPulling] = useState(false);
  const refresh = async () => { setPulling(true); await client.refetchQueries({ type: 'active' }).catch(() => {}); setPulling(false); };
  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} keyboardVerticalOffset={header} style={{ flex: 1, backgroundColor: C.canvas }}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={C.green} colors={[C.green]} />} contentContainerStyle={{ paddingBottom: inset.bottom + 40 }}>
        {top}<View style={{ padding: 16, paddingTop: 20 }}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export const Title = ({ children, sub }: { children: string; sub?: string }) => <View style={{ marginBottom: 20 }}><Heading size={34}>{children}</Heading>{!!sub && <T size={17} color={C.muted} style={{ marginTop: 8 }}>{sub}</T>}</View>;
/** A section with nothing in it isn't shown. */
export const Section = ({ title, show, more, children }: { title: string; show: number; more?: () => void; children: ReactNode }) => show ? (
  <View style={{ marginBottom: 40 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, marginBottom: 16 }}><Heading size={25} style={{ flex: 1 }}>{title}</Heading>{more && <T accessibilityRole="link" accessibilityLabel={`See all, ${title}`} suppressHighlighting onPress={more} w={500} color={C.green} style={{ textDecorationLine: 'underline', paddingVertical: 8 }}>See all</T>}</View>
    {children}
  </View>
) : null;
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }, style]}>{children}</View>;
export const Notice = ({ children }: { children: string }) => <View accessibilityRole="alert" style={s.notice}><T>{children}</T></View>;

const s = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  button: { minHeight: 46, paddingHorizontal: 20, borderRadius: 23, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 1, right: 0, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, backgroundColor: C.danger, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', gap: 4, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 2 },
  sheet: { backgroundColor: C.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, flexShrink: 1 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 20, paddingRight: 8, paddingVertical: 12 },
  input: { minHeight: 48, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, fontFamily: F[400], color: C.ink, backgroundColor: C.surface, borderWidth: 1, borderColor: C.edge, borderRadius: 10 },
  check: { flexDirection: 'row', gap: 12, minHeight: 44, paddingVertical: 10 },
  box: { width: 22, height: 22, marginTop: 1, borderRadius: 5, borderWidth: 1.5, borderColor: '#8b877c', alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#8b877c' },
  chip: { minHeight: 44, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: C.edge, backgroundColor: C.surface, paddingHorizontal: 16 },
  empty: { borderRadius: 16, backgroundColor: C.greenSoft, paddingHorizontal: 24, paddingVertical: 40, gap: 8 },
  notice: { borderRadius: 12, backgroundColor: C.marigold, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 16 },
});
